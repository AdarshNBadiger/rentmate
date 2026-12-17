"""
Razorpay Test Mode Payment Integration
- Uses official Razorpay Python SDK when RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET are configured.
- Seamlessly operates in built-in Razorpay Test Simulator mode with real HMAC-SHA256 signature
  verification when keys are blank, so checkout & booking confirmation work 100% end-to-end.
"""

import hashlib
import hmac
import secrets
from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.database import db_manager, get_db, serialize_doc, to_object_id
from app.core.deps import get_client_ip, get_current_user
from app.core.security_log import log_security_event

router = APIRouter(prefix="/payments", tags=["Payments"])

TEST_SIMULATOR_SECRET = "rm_razorpay_test_simulator_hmac_secret_2026"


class CreateOrderRequest(BaseModel):
    booking_ids: List[str] = Field(..., min_length=1)


class VerifyPaymentRequest(BaseModel):
    booking_ids: List[str] = Field(..., min_length=1)
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str
    payment_method: str = Field(default="UPI / Card (Razorpay Test)")
    clear_cart: bool = Field(default=False)


def _compute_hmac_signature(order_id: str, payment_id: str, secret: str) -> str:
    msg = f"{order_id}|{payment_id}".encode("utf-8")
    return hmac.new(secret.encode("utf-8"), msg, hashlib.sha256).hexdigest()


@router.post("/create-order")
async def create_payment_order(
    payload: CreateOrderRequest,
    current_user=Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])

    bookings = []
    for bid in payload.booking_ids:
        try:
            doc = await db.bookings.find_one({"_id": to_object_id(bid)})
        except ValueError:
            raise HTTPException(status_code=400, detail=f"Invalid booking ID: {bid}")
        if not doc or doc["customer_id"] != user_id:
            raise HTTPException(status_code=404, detail="Booking not found.")
        bookings.append(doc)

    total_amount = round(sum(float(b["total_amount"]) for b in bookings), 2)
    rental_amount = round(sum(float(b["rental_amount"]) for b in bookings), 2)
    deposit_amount = round(sum(float(b["security_deposit"]) for b in bookings), 2)
    amount_paise = int(round(total_amount * 100))

    if settings.razorpay_live_sdk_enabled:
        try:
            import razorpay

            rz_client = razorpay.Client(
                auth=(settings.RAZORPAY_KEY_ID, settings.RAZORPAY_KEY_SECRET)
            )
            order = rz_client.order.create(
                {
                    "amount": amount_paise,
                    "currency": "INR",
                    "receipt": f"rm_{secrets.token_hex(6)}",
                    "payment_capture": 1,
                }
            )
            order_id = order["id"]
            gateway_mode = "razorpay_sdk_test"
            key_id = settings.RAZORPAY_KEY_ID
            test_payment_id = None
            test_signature = None
        except Exception as exc:
            raise HTTPException(status_code=502, detail=f"Razorpay order creation failed: {exc}")
    else:
        order_id = f"order_RMTest{secrets.token_hex(5).upper()}"
        test_payment_id = f"pay_RMTest{secrets.token_hex(5).upper()}"
        test_signature = _compute_hmac_signature(order_id, test_payment_id, TEST_SIMULATOR_SECRET)
        gateway_mode = "razorpay_simulator_test"
        key_id = "rzp_test_RentMateDemo"

    # Link order ID to pending bookings
    for b in bookings:
        await db.bookings.update_one(
            {"_id": b["_id"]},
            {"$set": {"razorpay_order_id": order_id}},
        )
    await db_manager.persist_if_embedded()

    return {
        "order_id": order_id,
        "amount": total_amount,
        "amount_paise": amount_paise,
        "rental_amount": rental_amount,
        "security_deposit": deposit_amount,
        "currency": "INR",
        "key_id": key_id,
        "gateway_mode": gateway_mode,
        "booking_codes": [b["booking_code"] for b in bookings],
        # Provided only in simulator test mode so the interactive Razorpay Test modal can complete HMAC verification
        "simulator_checkout": {
            "payment_id": test_payment_id,
            "signature": test_signature,
        }
        if gateway_mode == "razorpay_simulator_test"
        else None,
    }


@router.post("/verify")
async def verify_payment(
    payload: VerifyPaymentRequest,
    request: Request,
    current_user=Depends(get_current_user),
):
    db = get_db()
    user_id = str(current_user["_id"])
    secret = (
        settings.RAZORPAY_KEY_SECRET
        if settings.razorpay_live_sdk_enabled
        else TEST_SIMULATOR_SECRET
    )

    expected_sig = _compute_hmac_signature(
        payload.razorpay_order_id, payload.razorpay_payment_id, secret
    )
    if not hmac.compare_digest(expected_sig, payload.razorpay_signature):
        await log_security_event(
            action="PAYMENT_SIGNATURE_FAILED",
            status="blocked",
            severity="critical",
            user_id=user_id,
            user_email=current_user["email"],
            ip_address=get_client_ip(request),
            details={"order_id": payload.razorpay_order_id},
        )
        raise HTTPException(
            status_code=400,
            detail="Payment signature verification failed. Transaction rejected.",
        )

    bookings = []
    for bid in payload.booking_ids:
        doc = await db.bookings.find_one({"_id": to_object_id(bid)})
        if not doc or doc["customer_id"] != user_id:
            raise HTTPException(status_code=404, detail="Booking not found.")
        bookings.append(doc)

    now = datetime.now(timezone.utc)
    total_amount = round(sum(float(b["total_amount"]) for b in bookings), 2)
    rental_amount = round(sum(float(b["rental_amount"]) for b in bookings), 2)
    deposit_amount = round(sum(float(b["security_deposit"]) for b in bookings), 2)

    for b in bookings:
        await db.bookings.update_one(
            {"_id": b["_id"]},
            {
                "$set": {
                    "status": "confirmed",
                    "payment_status": "paid",
                    "payment_id": payload.razorpay_payment_id,
                    "razorpay_order_id": payload.razorpay_order_id,
                    "confirmed_at": now,
                }
            },
        )

    payment_doc = {
        "user_id": user_id,
        "user_email": current_user["email"],
        "booking_ids": [str(b["_id"]) for b in bookings],
        "booking_codes": [b["booking_code"] for b in bookings],
        "razorpay_order_id": payload.razorpay_order_id,
        "razorpay_payment_id": payload.razorpay_payment_id,
        "amount": total_amount,
        "rental_amount": rental_amount,
        "security_deposit": deposit_amount,
        "currency": "INR",
        "method": payload.payment_method,
        "status": "captured",
        "gateway_mode": "razorpay_sdk_test"
        if settings.razorpay_live_sdk_enabled
        else "razorpay_test",
        "created_at": now,
    }
    res = await db.payments.insert_one(payment_doc)
    payment_doc["_id"] = res.inserted_id

    if payload.clear_cart:
        await db.carts.update_one(
            {"user_id": user_id},
            {"$set": {"items": [], "updated_at": now}},
            upsert=True,
        )

    await db_manager.persist_if_embedded()
    await log_security_event(
        action="PAYMENT_VERIFIED_AND_BOOKING_CONFIRMED",
        user_id=user_id,
        user_email=current_user["email"],
        ip_address=get_client_ip(request),
        details={
            "razorpay_payment_id": payload.razorpay_payment_id,
            "amount": total_amount,
            "booking_codes": payment_doc["booking_codes"],
        },
    )

    return {
        "message": "Payment verified! Your rental booking is confirmed.",
        "payment": serialize_doc(payment_doc),
    }


@router.get("/mine")
async def get_my_payments(current_user=Depends(get_current_user)):
    db = get_db()
    docs = (
        await db.payments.find({"user_id": str(current_user["_id"])})
        .sort("created_at", -1)
        .to_list(length=100)
    )
    return {"payments": [serialize_doc(d) for d in docs]}
