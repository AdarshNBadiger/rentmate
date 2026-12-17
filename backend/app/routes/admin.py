"""
Admin Panel Full-Project Management Routes
Covers all 9 MongoDB collections:
- Overview analytics & booking breakdown
- Users / Customers / Sellers / Admins management (role change, verify, suspend, delete)
- Products & Categories oversight
- Bookings / Rental Orders management
- Payments & Revenue ledger
- Customer Reviews moderation
- Live MongoDB Collection Inspector
"""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel

from app.core.crypto import decrypt_field_if_present
from app.core.database import COLLECTIONS, db_manager, get_db, serialize_doc, to_object_id
from app.core.deps import format_user_public, get_client_ip, require_roles
from app.core.security_log import log_security_event

router = APIRouter(prefix="/admin", tags=["Admin"])


class UserAdminUpdate(BaseModel):
    is_active: Optional[bool] = None
    is_verified_seller: Optional[bool] = None
    role: Optional[str] = None


@router.get("/overview")
async def admin_overview(admin=Depends(require_roles("admin"))):
    db = get_db()

    total_users = await db.users.count_documents({})
    total_customers = await db.users.count_documents({"role": "customer"})
    total_sellers = await db.users.count_documents({"role": "seller"})
    total_admins = await db.users.count_documents({"role": "admin"})
    total_products = await db.products.count_documents({})
    total_categories = await db.categories.count_documents({})
    total_bookings = await db.bookings.count_documents({})
    active_bookings = await db.bookings.count_documents({"status": {"$in": ["confirmed", "active"]}})
    total_reviews = await db.reviews.count_documents({})
    total_payments = await db.payments.count_documents({})
    total_carts = await db.carts.count_documents({})
    total_wishlists = await db.wishlists.count_documents({})
    total_security_logs = await db.security_logs.count_documents({})

    payments = await db.payments.find({"status": "captured"}).to_list(length=2000)
    total_revenue = round(sum(float(p.get("rental_amount", 0)) for p in payments), 2)
    total_volume = round(sum(float(p.get("amount", 0)) for p in payments), 2)
    deposits_held = round(sum(float(p.get("security_deposit", 0)) for p in payments), 2)

    # Category product distribution
    categories = await db.categories.find({}).sort("display_order", 1).to_list(length=50)
    category_breakdown = []
    for cat in categories:
        count = await db.products.count_documents({"category_slug": cat["slug"]})
        category_breakdown.append(
            {"name": cat["name"], "slug": cat["slug"], "product_count": count}
        )

    # Booking status distribution
    booking_status_breakdown = {}
    for st in ("pending", "confirmed", "active", "completed", "cancelled"):
        booking_status_breakdown[st] = await db.bookings.count_documents({"status": st})

    recent_bookings = (
        await db.bookings.find({}).sort("created_at", -1).limit(8).to_list(length=8)
    )
    formatted_recent = []
    for b in recent_bookings:
        sb = serialize_doc(b)
        sb.pop("delivery_address_encrypted", None)
        formatted_recent.append(sb)

    return {
        "stats": {
            "total_users": total_users,
            "total_customers": total_customers,
            "total_sellers": total_sellers,
            "total_admins": total_admins,
            "total_products": total_products,
            "total_categories": total_categories,
            "total_bookings": total_bookings,
            "active_bookings": active_bookings,
            "total_reviews": total_reviews,
            "total_payments": total_payments,
            "total_carts": total_carts,
            "total_wishlists": total_wishlists,
            "total_security_logs": total_security_logs,
            "total_revenue": total_revenue,
            "total_volume": total_volume,
            "deposits_held": deposits_held,
            "database_mode": db_manager.mode,
        },
        "category_breakdown": category_breakdown,
        "booking_status_breakdown": booking_status_breakdown,
        "recent_bookings": formatted_recent,
    }


@router.get("/users")
async def admin_list_users(
    role: Optional[str] = Query(default=None),
    admin=Depends(require_roles("admin")),
):
    db = get_db()
    query = {}
    if role and role != "all":
        query["role"] = role
    docs = await db.users.find(query).sort("created_at", -1).to_list(length=300)
    return {"users": [format_user_public(u, include_decrypted_pii=True) for u in docs]}


@router.patch("/users/{user_id}")
async def admin_update_user(
    user_id: str,
    payload: UserAdminUpdate,
    request: Request,
    admin=Depends(require_roles("admin")),
):
    db = get_db()
    try:
        oid = to_object_id(user_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid user ID.")

    user = await db.users.find_one({"_id": oid})
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    if str(user["_id"]) == str(admin["_id"]):
        if payload.is_active is False:
            raise HTTPException(status_code=400, detail="You cannot suspend your own admin account.")
        if payload.role is not None and payload.role != "admin":
            raise HTTPException(status_code=400, detail="You cannot demote your own admin role.")

    updates = {}
    if payload.is_active is not None:
        updates["is_active"] = payload.is_active
    if payload.is_verified_seller is not None:
        updates["is_verified_seller"] = payload.is_verified_seller
    if payload.role is not None and payload.role in ("customer", "seller", "admin"):
        updates["role"] = payload.role

    if updates:
        updates["updated_at"] = datetime.now(timezone.utc)
        await db.users.update_one({"_id": oid}, {"$set": updates})
        if "is_verified_seller" in updates:
            await db.products.update_many(
                {"seller_id": user_id},
                {"$set": {"seller_verified": updates["is_verified_seller"]}},
            )
        await db_manager.persist_if_embedded()

    updated = await db.users.find_one({"_id": oid})
    await log_security_event(
        action="ADMIN_USER_UPDATED",
        user_id=str(admin["_id"]),
        user_email=admin["email"],
        ip_address=get_client_ip(request),
        details={"target_email": user["email"], "changes": {k: str(v) for k, v in updates.items()}},
    )
    return {
        "message": "User updated successfully.",
        "user": format_user_public(updated, include_decrypted_pii=True),
    }


@router.delete("/users/{user_id}")
async def admin_delete_user(
    user_id: str,
    request: Request,
    admin=Depends(require_roles("admin")),
):
    db = get_db()
    try:
        oid = to_object_id(user_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid user ID.")

    user = await db.users.find_one({"_id": oid})
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    if str(user["_id"]) == str(admin["_id"]):
        raise HTTPException(status_code=400, detail="You cannot delete your own admin account.")

    await db.users.delete_one({"_id": oid})
    await db_manager.persist_if_embedded()
    await log_security_event(
        action="ADMIN_USER_DELETED",
        severity="warning",
        user_id=str(admin["_id"]),
        user_email=admin["email"],
        ip_address=get_client_ip(request),
        details={"deleted_email": user["email"], "deleted_role": user.get("role")},
    )
    return {"message": f"User '{user['email']}' removed."}


@router.get("/bookings")
async def admin_list_bookings(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    admin=Depends(require_roles("admin")),
):
    db = get_db()
    query = {}
    if status_filter and status_filter != "all":
        query["status"] = status_filter
    docs = await db.bookings.find(query).sort("created_at", -1).to_list(length=300)
    out = []
    for d in docs:
        sb = serialize_doc(d)
        sb.pop("delivery_address_encrypted", None)
        sb["delivery_address"] = decrypt_field_if_present(d.get("delivery_address_encrypted"))
        out.append(sb)
    return {"bookings": out}


@router.get("/products")
async def admin_list_products(admin=Depends(require_roles("admin"))):
    db = get_db()
    docs = await db.products.find({}).sort("created_at", -1).to_list(length=300)
    return {"products": [serialize_doc(d) for d in docs]}


@router.get("/payments")
async def admin_list_payments(admin=Depends(require_roles("admin"))):
    db = get_db()
    docs = await db.payments.find({}).sort("created_at", -1).to_list(length=300)
    payments = [serialize_doc(d) for d in docs]
    total_volume = round(sum(float(p.get("amount", 0)) for p in payments if p.get("status") == "captured"), 2)
    total_rental = round(sum(float(p.get("rental_amount", 0)) for p in payments if p.get("status") == "captured"), 2)
    total_deposit = round(sum(float(p.get("security_deposit", 0)) for p in payments if p.get("status") == "captured"), 2)
    return {
        "payments": payments,
        "summary": {
            "total_transactions": len(payments),
            "total_volume": total_volume,
            "total_rental_revenue": total_rental,
            "total_deposits_collected": total_deposit,
        },
    }


@router.get("/reviews")
async def admin_list_reviews(admin=Depends(require_roles("admin"))):
    db = get_db()
    docs = await db.reviews.find({}).sort("created_at", -1).to_list(length=300)
    return {"reviews": [serialize_doc(d) for d in docs]}


@router.delete("/reviews/{review_id}")
async def admin_delete_review(
    review_id: str,
    request: Request,
    admin=Depends(require_roles("admin")),
):
    db = get_db()
    try:
        oid = to_object_id(review_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid review ID.")

    review = await db.reviews.find_one({"_id": oid})
    if not review:
        raise HTTPException(status_code=404, detail="Review not found.")

    await db.reviews.delete_one({"_id": oid})

    # Recompute product rating after moderation
    product_id = review.get("product_id")
    if product_id:
        remaining = await db.reviews.find({"product_id": product_id}).to_list(length=500)
        avg = round(sum(r["rating"] for r in remaining) / len(remaining), 1) if remaining else 4.8
        try:
            await db.products.update_one(
                {"_id": to_object_id(product_id)},
                {"$set": {"rating": avg, "review_count": len(remaining)}},
            )
        except Exception:
            pass

    await db_manager.persist_if_embedded()
    await log_security_event(
        action="ADMIN_REVIEW_DELETED",
        user_id=str(admin["_id"]),
        user_email=admin["email"],
        ip_address=get_client_ip(request),
        details={"review_id": review_id, "product": review.get("product_name")},
    )
    return {"message": "Review removed and product rating recalculated."}


@router.get("/database-inspector")
async def admin_database_inspector(
    collection: str = Query(default="users"),
    limit: int = Query(default=25, ge=1, le=100),
    admin=Depends(require_roles("admin")),
):
    """Live MongoDB Collection Inspector for Admin Panel & project audit demonstration."""
    db = get_db()
    allowed = [c for c in COLLECTIONS if c != "revoked_tokens"]
    if collection not in allowed:
        collection = "users"

    counts = {}
    for col_name in allowed:
        counts[col_name] = await db[col_name].count_documents({})

    docs = await db[collection].find({}).sort("created_at", -1).limit(limit).to_list(length=limit)
    serialized = []
    for d in docs:
        sd = serialize_doc(d)
        # Never leak raw password reset token hashes; keep Argon2id prefix visible for audit proof
        sd.pop("reset_token_hash", None)
        sd.pop("reset_token_expires", None)
        serialized.append(sd)

    return {
        "database_mode": db_manager.mode,
        "selected_collection": collection,
        "collection_counts": counts,
        "documents": serialized,
    }
