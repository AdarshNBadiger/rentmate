"""Rental Booking Engine, Smart Pricing Calculator, Availability Check, and Cancellation Policies."""

import secrets
from datetime import date, datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.core.crypto import decrypt_field_if_present, encrypt_field_if_present, sanitize_text
from app.core.database import db_manager, get_db, serialize_doc, to_object_id
from app.core.deps import get_client_ip, get_current_user, require_roles
from app.core.security_log import log_security_event

router = APIRouter(prefix="/bookings", tags=["Bookings"])

CANCELLATION_POLICY_TEXT = (
    "Free cancellation (>48h before start): 100% refund. "
    "24–48h before start: 75% rental refund. "
    "<24h before start: 50% rental refund. "
    "Security deposit is always 100% refundable upon cancellation."
)


def parse_iso_date(date_str: str) -> date:
    try:
        return date.fromisoformat(date_str.strip())
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid date format '{date_str}'. Expected YYYY-MM-DD.",
        ) from exc


def calculate_rental_pricing(
    product: Dict[str, Any],
    start_date_str: str,
    end_date_str: str,
    quantity: int = 1,
) -> Dict[str, Any]:
    """
    Calculates duration and optimal tiered rental price (combining monthly -> weekly -> daily rates)
    plus refundable security deposit.
    """
    start_d = parse_iso_date(start_date_str)
    end_d = parse_iso_date(end_date_str)
    if end_d < start_d:
        raise HTTPException(
            status_code=400,
            detail="End date must be on or after the start date.",
        )

    duration_days = (end_d - start_d).days + 1
    if duration_days > 365:
        raise HTTPException(status_code=400, detail="Maximum single rental duration is 365 days.")

    daily = float(product.get("price_daily", 0))
    weekly = float(product.get("price_weekly", daily * 6))
    monthly = float(product.get("price_monthly", daily * 24))
    deposit_unit = float(product.get("security_deposit", 0))

    # Smart optimal tier breakdown
    remaining = duration_days
    months = remaining // 30
    remaining %= 30
    weeks = remaining // 7
    days = remaining % 7

    tiered_unit_price = months * monthly + weeks * weekly + days * daily
    # Ensure tiered never exceeds pure daily or monthly ceiling
    pure_daily_price = duration_days * daily
    if duration_days >= 25 and (months == 0) and monthly < tiered_unit_price:
        unit_rental = monthly
        tier_label = "Monthly Saver Plan"
    elif duration_days >= 5 and duration_days < 7 and weekly < tiered_unit_price:
        unit_rental = weekly
        tier_label = "Weekly Saver Plan"
    else:
        unit_rental = min(tiered_unit_price, pure_daily_price)
        parts = []
        if months:
            parts.append(f"{months} mo")
        if weeks:
            parts.append(f"{weeks} wk")
        if days:
            parts.append(f"{days} day{'s' if days > 1 else ''}")
        tier_label = " + ".join(parts) if parts else f"{duration_days} day"

    rental_amount = round(unit_rental * quantity, 2)
    security_deposit = round(deposit_unit * quantity, 2)
    total_amount = round(rental_amount + security_deposit, 2)
    savings = round(max(0.0, (pure_daily_price - unit_rental) * quantity), 2)

    return {
        "start_date": start_d.isoformat(),
        "end_date": end_d.isoformat(),
        "duration_days": duration_days,
        "quantity": quantity,
        "tier_label": tier_label,
        "rental_amount": rental_amount,
        "security_deposit": security_deposit,
        "total_amount": total_amount,
        "savings": savings,
    }


async def check_product_availability(
    product_id: str,
    start_date_str: str,
    end_date_str: str,
    quantity: int = 1,
) -> Dict[str, Any]:
    db = get_db()
    try:
        oid = to_object_id(product_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid product ID.")

    product = await db.products.find_one({"_id": oid})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")

    start_d = parse_iso_date(start_date_str)
    end_d = parse_iso_date(end_date_str)
    if end_d < start_d:
        raise HTTPException(status_code=400, detail="End date must be on or after start date.")

    if not product.get("is_available", True):
        return {
            "available": False,
            "reason": "This product is currently paused by the owner.",
            "remaining_stock": 0,
            "product": product,
        }

    # Find overlapping bookings
    existing = await db.bookings.find(
        {
            "product_id": product_id,
            "status": {"$in": ["pending", "confirmed", "active"]},
        }
    ).to_list(length=500)

    overlapping_qty = 0
    for b in existing:
        b_start = date.fromisoformat(b["start_date"])
        b_end = date.fromisoformat(b["end_date"])
        if b_start <= end_d and b_end >= start_d:
            overlapping_qty += int(b.get("quantity", 1))

    stock = int(product.get("stock_count", 1))
    remaining_stock = max(0, stock - overlapping_qty)
    available = remaining_stock >= quantity

    return {
        "available": available,
        "reason": "Available for your selected dates!" if available else f"Only {remaining_stock} unit(s) available for those dates.",
        "remaining_stock": remaining_stock,
        "product": product,
    }


class AvailabilityRequest(BaseModel):
    product_id: str
    start_date: str
    end_date: str
    quantity: int = Field(default=1, ge=1, le=20)


class DirectBookingRequest(BaseModel):
    product_id: str
    start_date: str
    end_date: str
    quantity: int = Field(default=1, ge=1, le=20)
    delivery_address: str = Field(..., min_length=5, max_length=300)
    notes: Optional[str] = Field(default="", max_length=300)


class CartCheckoutBookingRequest(BaseModel):
    delivery_address: str = Field(..., min_length=5, max_length=300)
    notes: Optional[str] = Field(default="", max_length=300)


class BookingStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(pending|confirmed|active|completed|cancelled)$")


def _format_booking(doc: Dict[str, Any], include_address: bool = False) -> Dict[str, Any]:
    out = serialize_doc(doc)
    out.pop("delivery_address_encrypted", None)
    if include_address:
        out["delivery_address"] = decrypt_field_if_present(doc.get("delivery_address_encrypted"))
    return out


@router.post("/check-availability")
async def check_availability_endpoint(payload: AvailabilityRequest):
    avail = await check_product_availability(
        payload.product_id, payload.start_date, payload.end_date, payload.quantity
    )
    pricing = calculate_rental_pricing(
        avail["product"], payload.start_date, payload.end_date, payload.quantity
    )
    return {
        "available": avail["available"],
        "reason": avail["reason"],
        "remaining_stock": avail["remaining_stock"],
        "pricing": pricing,
        "cancellation_policy": CANCELLATION_POLICY_TEXT,
    }


@router.post("/direct", status_code=status.HTTP_201_CREATED)
async def create_direct_booking(
    payload: DirectBookingRequest,
    request: Request,
    current_user=Depends(get_current_user),
):
    """Creates a pending booking directly from 'Rent Now' (ready for Razorpay Test Mode confirmation)."""
    avail = await check_product_availability(
        payload.product_id, payload.start_date, payload.end_date, payload.quantity
    )
    if not avail["available"]:
        raise HTTPException(status_code=409, detail=avail["reason"])

    product = avail["product"]
    pricing = calculate_rental_pricing(
        product, payload.start_date, payload.end_date, payload.quantity
    )

    db = get_db()
    code = f"RM-{datetime.now(timezone.utc).year}-{secrets.randbelow(90000) + 10000}"
    doc = {
        "booking_code": code,
        "customer_id": str(current_user["_id"]),
        "customer_name": current_user["name"],
        "customer_email": current_user["email"],
        "seller_id": product["seller_id"],
        "seller_name": product.get("seller_name", "Verified Partner"),
        "product_id": str(product["_id"]),
        "product_name": product["name"],
        "product_image": (product.get("images") or [""])[0],
        "start_date": pricing["start_date"],
        "end_date": pricing["end_date"],
        "duration_days": pricing["duration_days"],
        "quantity": payload.quantity,
        "tier_label": pricing["tier_label"],
        "rental_amount": pricing["rental_amount"],
        "security_deposit": pricing["security_deposit"],
        "total_amount": pricing["total_amount"],
        "status": "pending",
        "payment_status": "unpaid",
        "payment_id": None,
        "razorpay_order_id": None,
        "delivery_address_encrypted": encrypt_field_if_present(
            sanitize_text(payload.delivery_address, 300)
        ),
        "notes": sanitize_text(payload.notes, 300),
        "cancellation_policy": CANCELLATION_POLICY_TEXT,
        "created_at": datetime.now(timezone.utc),
    }

    res = await db.bookings.insert_one(doc)
    doc["_id"] = res.inserted_id
    await db_manager.persist_if_embedded()
    await log_security_event(
        action="BOOKING_CREATED",
        user_id=str(current_user["_id"]),
        user_email=current_user["email"],
        ip_address=get_client_ip(request),
        details={"booking_code": code, "product": product["name"], "total": pricing["total_amount"]},
    )

    return {
        "message": "Booking initialized. Complete payment to confirm.",
        "booking": _format_booking(doc, include_address=True),
    }


@router.post("/from-cart", status_code=status.HTTP_201_CREATED)
async def create_bookings_from_cart(
    payload: CartCheckoutBookingRequest,
    request: Request,
    current_user=Depends(get_current_user),
):
    """Converts all items in the user's cart into bookings ready for Razorpay payment."""
    db = get_db()
    user_id = str(current_user["_id"])
    cart = await db.carts.find_one({"user_id": user_id})
    items = (cart or {}).get("items", [])
    if not items:
        raise HTTPException(status_code=400, detail="Your rental cart is empty.")

    validated_entries = []
    for item in items:
        avail = await check_product_availability(
            item["product_id"],
            item["start_date"],
            item["end_date"],
            int(item.get("quantity", 1)),
        )
        if not avail["available"]:
            raise HTTPException(
                status_code=409,
                detail=f"{avail['product']['name']}: {avail['reason']}",
            )
        pricing = calculate_rental_pricing(
            avail["product"],
            item["start_date"],
            item["end_date"],
            int(item.get("quantity", 1)),
        )
        validated_entries.append((avail["product"], pricing, int(item.get("quantity", 1))))

    created_bookings = []
    enc_addr = encrypt_field_if_present(sanitize_text(payload.delivery_address, 300))
    now = datetime.now(timezone.utc)

    for product, pricing, qty in validated_entries:
        code = f"RM-{now.year}-{secrets.randbelow(90000) + 10000}"
        doc = {
            "booking_code": code,
            "customer_id": user_id,
            "customer_name": current_user["name"],
            "customer_email": current_user["email"],
            "seller_id": product["seller_id"],
            "seller_name": product.get("seller_name", "Verified Partner"),
            "product_id": str(product["_id"]),
            "product_name": product["name"],
            "product_image": (product.get("images") or [""])[0],
            "start_date": pricing["start_date"],
            "end_date": pricing["end_date"],
            "duration_days": pricing["duration_days"],
            "quantity": qty,
            "tier_label": pricing["tier_label"],
            "rental_amount": pricing["rental_amount"],
            "security_deposit": pricing["security_deposit"],
            "total_amount": pricing["total_amount"],
            "status": "pending",
            "payment_status": "unpaid",
            "payment_id": None,
            "razorpay_order_id": None,
            "delivery_address_encrypted": enc_addr,
            "notes": sanitize_text(payload.notes, 300),
            "cancellation_policy": CANCELLATION_POLICY_TEXT,
            "created_at": now,
        }
        res = await db.bookings.insert_one(doc)
        doc["_id"] = res.inserted_id
        created_bookings.append(_format_booking(doc, include_address=True))

    await db_manager.persist_if_embedded()
    await log_security_event(
        action="CART_BOOKINGS_CREATED",
        user_id=user_id,
        user_email=current_user["email"],
        ip_address=get_client_ip(request),
        details={"count": len(created_bookings)},
    )

    total_amount = round(sum(b["total_amount"] for b in created_bookings), 2)
    return {
        "message": f"{len(created_bookings)} booking(s) created. Proceed to payment.",
        "bookings": created_bookings,
        "total_amount": total_amount,
    }


@router.get("/mine")
async def get_my_bookings(current_user=Depends(get_current_user)):
    db = get_db()
    docs = (
        await db.bookings.find({"customer_id": str(current_user["_id"])})
        .sort("created_at", -1)
        .to_list(length=200)
    )
    return {"bookings": [_format_booking(d, include_address=True) for d in docs]}


@router.get("/seller")
async def get_seller_bookings(current_user=Depends(require_roles("seller", "admin"))):
    db = get_db()
    query = {} if current_user["role"] == "admin" else {"seller_id": str(current_user["_id"])}
    docs = await db.bookings.find(query).sort("created_at", -1).to_list(length=300)
    bookings = [_format_booking(d, include_address=True) for d in docs]

    total_earnings = round(
        sum(
            float(b.get("rental_amount", 0))
            for b in bookings
            if b.get("status") in ("confirmed", "active", "completed")
            and b.get("payment_status") == "paid"
        ),
        2,
    )
    active_count = sum(1 for b in bookings if b.get("status") in ("confirmed", "active"))
    pending_count = sum(1 for b in bookings if b.get("status") == "pending")
    completed_count = sum(1 for b in bookings if b.get("status") == "completed")

    return {
        "bookings": bookings,
        "stats": {
            "total_earnings": total_earnings,
            "active_rentals": active_count,
            "pending_requests": pending_count,
            "completed_rentals": completed_count,
            "total_bookings": len(bookings),
        },
    }


@router.post("/{booking_id}/cancel")
async def cancel_booking(
    booking_id: str,
    request: Request,
    current_user=Depends(get_current_user),
):
    db = get_db()
    try:
        oid = to_object_id(booking_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid booking ID.")

    booking = await db.bookings.find_one({"_id": oid})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")

    user_id = str(current_user["_id"])
    if (
        current_user["role"] != "admin"
        and booking["customer_id"] != user_id
        and booking["seller_id"] != user_id
    ):
        raise HTTPException(status_code=403, detail="You are not authorized to cancel this booking.")

    if booking["status"] in ("completed", "cancelled"):
        raise HTTPException(
            status_code=400,
            detail=f"Booking cannot be cancelled because it is already {booking['status']}.",
        )
    if booking["status"] == "active" and current_user["role"] == "customer":
        raise HTTPException(
            status_code=400,
            detail="Active ongoing rentals cannot be self-cancelled. Please contact the owner or support for early return.",
        )

    # Calculate policy-based refund
    start_dt = datetime.fromisoformat(booking["start_date"]).replace(tzinfo=timezone.utc)
    hours_until_start = (start_dt - datetime.now(timezone.utc)).total_seconds() / 3600.0

    rental_amt = float(booking.get("rental_amount", 0))
    deposit_amt = float(booking.get("security_deposit", 0))

    if booking.get("payment_status") != "paid":
        refund_pct = 0
        refund_amount = 0.0
        refund_note = "Booking was unpaid — cancelled with no charge."
    elif hours_until_start >= 48:
        refund_pct = 100
        refund_amount = round(rental_amt + deposit_amt, 2)
        refund_note = "Cancelled >48h before start: 100% rental + 100% security deposit refunded."
    elif hours_until_start >= 24:
        refund_pct = 75
        refund_amount = round(rental_amt * 0.75 + deposit_amt, 2)
        refund_note = "Cancelled 24–48h before start: 75% rental + 100% security deposit refunded."
    else:
        refund_pct = 50
        refund_amount = round(rental_amt * 0.50 + deposit_amt, 2)
        refund_note = "Cancelled <24h before start: 50% rental + 100% security deposit refunded."

    await db.bookings.update_one(
        {"_id": oid},
        {
            "$set": {
                "status": "cancelled",
                "refund_amount": refund_amount,
                "refund_percent": refund_pct,
                "refund_note": refund_note,
                "cancelled_at": datetime.now(timezone.utc),
            }
        },
    )
    await db_manager.persist_if_embedded()
    await log_security_event(
        action="BOOKING_CANCELLED",
        user_id=user_id,
        user_email=current_user["email"],
        ip_address=get_client_ip(request),
        details={"booking_code": booking["booking_code"], "refund_amount": refund_amount},
    )

    updated = await db.bookings.find_one({"_id": oid})
    return {
        "message": refund_note,
        "booking": _format_booking(updated, include_address=True),
    }


@router.patch("/{booking_id}/status")
async def update_booking_status(
    booking_id: str,
    payload: BookingStatusUpdate,
    request: Request,
    current_user=Depends(require_roles("seller", "admin")),
):
    db = get_db()
    try:
        oid = to_object_id(booking_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid booking ID.")

    booking = await db.bookings.find_one({"_id": oid})
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found.")

    if current_user["role"] != "admin" and booking["seller_id"] != str(current_user["_id"]):
        raise HTTPException(status_code=403, detail="Not authorized to manage this booking.")

    await db.bookings.update_one(
        {"_id": oid},
        {"$set": {"status": payload.status, "updated_at": datetime.now(timezone.utc)}},
    )
    await db_manager.persist_if_embedded()
    await log_security_event(
        action="BOOKING_STATUS_UPDATED",
        user_id=str(current_user["_id"]),
        user_email=current_user["email"],
        ip_address=get_client_ip(request),
        details={"booking_code": booking["booking_code"], "new_status": payload.status},
    )

    updated = await db.bookings.find_one({"_id": oid})
    return {
        "message": f"Booking status updated to {payload.status}.",
        "booking": _format_booking(updated, include_address=True),
    }
