"""Persistent MongoDB Wishlist Routes."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from app.core.database import db_manager, get_db, serialize_doc, to_object_id
from app.core.deps import get_current_user

router = APIRouter(prefix="/wishlist", tags=["Wishlist"])


async def _hydrate_wishlist(user_id: str):
    db = get_db()
    wl = await db.wishlists.find_one({"user_id": user_id})
    product_ids = (wl or {}).get("product_ids", [])

    products = []
    for pid in product_ids:
        try:
            doc = await db.products.find_one({"_id": to_object_id(pid)})
            if doc:
                products.append(serialize_doc(doc))
        except Exception:
            continue

    return {
        "product_ids": [p["id"] for p in products],
        "products": products,
        "count": len(products),
    }


@router.get("")
async def get_wishlist(current_user=Depends(get_current_user)):
    return await _hydrate_wishlist(str(current_user["_id"]))


@router.post("/toggle/{product_id}")
async def toggle_wishlist(product_id: str, current_user=Depends(get_current_user)):
    db = get_db()
    try:
        oid = to_object_id(product_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid product ID.")

    product = await db.products.find_one({"_id": oid})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")

    user_id = str(current_user["_id"])
    wl = await db.wishlists.find_one({"user_id": user_id})
    ids = list((wl or {}).get("product_ids", []))

    if product_id in ids:
        ids.remove(product_id)
        action = "removed"
    else:
        ids.insert(0, product_id)
        action = "added"

    await db.wishlists.update_one(
        {"user_id": user_id},
        {"$set": {"user_id": user_id, "product_ids": ids, "updated_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    await db_manager.persist_if_embedded()

    result = await _hydrate_wishlist(user_id)
    result["action"] = action
    result["message"] = (
        "Added to your Wishlist!" if action == "added" else "Removed from Wishlist."
    )
    return result
