"""Persistent MongoDB Rental Cart Routes."""

from datetime import date, datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.database import db_manager, get_db, serialize_doc, to_object_id
from app.core.deps import get_current_user
from app.routes.bookings import calculate_rental_pricing

router = APIRouter(prefix="/cart", tags=["Cart"])


class CartItemAdd(BaseModel):
    product_id: str
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    quantity: int = Field(default=1, ge=1, le=20)


class CartItemUpdate(BaseModel):
    start_date: str
    end_date: str
    quantity: int = Field(default=1, ge=1, le=20)


async def _hydrate_cart(user_id: str):
    db = get_db()
    cart = await db.carts.find_one({"user_id": user_id})
    raw_items = (cart or {}).get("items", [])

    enriched_items = []
    rental_subtotal = 0.0
    deposit_total = 0.0
    savings_total = 0.0

    for item in raw_items:
        try:
            product = await db.products.find_one({"_id": to_object_id(item["product_id"])})
        except Exception:
            product = None
        if not product:
            continue

        pricing = calculate_rental_pricing(
            product,
            item["start_date"],
            item["end_date"],
            int(item.get("quantity", 1)),
        )
        rental_subtotal += pricing["rental_amount"]
        deposit_total += pricing["security_deposit"]
        savings_total += pricing["savings"]

        enriched_items.append(
            {
                "product_id": str(product["_id"]),
                "product": serialize_doc(product),
                "start_date": pricing["start_date"],
                "end_date": pricing["end_date"],
                "duration_days": pricing["duration_days"],
                "quantity": pricing["quantity"],
                "tier_label": pricing["tier_label"],
                "rental_amount": pricing["rental_amount"],
                "security_deposit": pricing["security_deposit"],
                "total_amount": pricing["total_amount"],
                "savings": pricing["savings"],
            }
        )

    return {
        "items": enriched_items,
        "item_count": len(enriched_items),
        "rental_subtotal": round(rental_subtotal, 2),
        "deposit_total": round(deposit_total, 2),
        "savings_total": round(savings_total, 2),
        "grand_total": round(rental_subtotal + deposit_total, 2),
    }


@router.get("")
async def get_cart(current_user=Depends(get_current_user)):
    return await _hydrate_cart(str(current_user["_id"]))


@router.post("/items")
async def add_to_cart(payload: CartItemAdd, current_user=Depends(get_current_user)):
    db = get_db()
    try:
        oid = to_object_id(payload.product_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid product ID.")

    product = await db.products.find_one({"_id": oid})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")
    if not product.get("is_available", True):
        raise HTTPException(status_code=400, detail="This product is currently unavailable.")

    today = date.today()
    start_str = payload.start_date or (today + timedelta(days=1)).isoformat()
    end_str = payload.end_date or (today + timedelta(days=3)).isoformat()
    # Validate dates & pricing
    calculate_rental_pricing(product, start_str, end_str, payload.quantity)

    user_id = str(current_user["_id"])
    cart = await db.carts.find_one({"user_id": user_id})
    items = list((cart or {}).get("items", []))

    updated = False
    for item in items:
        if item["product_id"] == payload.product_id:
            item["start_date"] = start_str
            item["end_date"] = end_str
            item["quantity"] = payload.quantity
            updated = True
            break

    if not updated:
        items.append(
            {
                "product_id": payload.product_id,
                "start_date": start_str,
                "end_date": end_str,
                "quantity": payload.quantity,
            }
        )

    await db.carts.update_one(
        {"user_id": user_id},
        {"$set": {"user_id": user_id, "items": items, "updated_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    await db_manager.persist_if_embedded()

    hydrated = await _hydrate_cart(user_id)
    hydrated["message"] = "Added to your RentMate cart!"
    return hydrated


@router.put("/items/{product_id}")
async def update_cart_item(
    product_id: str,
    payload: CartItemUpdate,
    current_user=Depends(get_current_user),
):
    db = get_db()
    try:
        product = await db.products.find_one({"_id": to_object_id(product_id)})
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid product ID.")
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")

    calculate_rental_pricing(product, payload.start_date, payload.end_date, payload.quantity)

    user_id = str(current_user["_id"])
    cart = await db.carts.find_one({"user_id": user_id})
    items = list((cart or {}).get("items", []))

    found = False
    for item in items:
        if item["product_id"] == product_id:
            item["start_date"] = payload.start_date
            item["end_date"] = payload.end_date
            item["quantity"] = payload.quantity
            found = True
            break

    if not found:
        raise HTTPException(status_code=404, detail="Item not found in cart.")

    await db.carts.update_one(
        {"user_id": user_id},
        {"$set": {"items": items, "updated_at": datetime.now(timezone.utc)}},
    )
    await db_manager.persist_if_embedded()
    hydrated = await _hydrate_cart(user_id)
    hydrated["message"] = "Cart updated."
    return hydrated


@router.delete("/items/{product_id}")
async def remove_cart_item(product_id: str, current_user=Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    cart = await db.carts.find_one({"user_id": user_id})
    items = [i for i in (cart or {}).get("items", []) if i["product_id"] != product_id]

    await db.carts.update_one(
        {"user_id": user_id},
        {"$set": {"items": items, "updated_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    await db_manager.persist_if_embedded()
    hydrated = await _hydrate_cart(user_id)
    hydrated["message"] = "Item removed from cart."
    return hydrated


@router.delete("")
async def clear_cart(current_user=Depends(get_current_user)):
    db = get_db()
    user_id = str(current_user["_id"])
    await db.carts.update_one(
        {"user_id": user_id},
        {"$set": {"items": [], "updated_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    await db_manager.persist_if_embedded()
    return await _hydrate_cart(user_id)
