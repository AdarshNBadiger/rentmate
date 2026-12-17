"""Product Ratings & Customer Reviews Routes."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.crypto import sanitize_text
from app.core.database import db_manager, get_db, serialize_doc, to_object_id
from app.core.deps import get_current_user

router = APIRouter(prefix="/reviews", tags=["Reviews"])


class ReviewCreate(BaseModel):
    product_id: str
    rating: int = Field(..., ge=1, le=5)
    title: str = Field(..., min_length=2, max_length=120)
    comment: str = Field(..., min_length=5, max_length=1000)


@router.get("/product/{product_id}")
async def list_product_reviews(product_id: str):
    db = get_db()
    docs = (
        await db.reviews.find({"product_id": product_id})
        .sort("created_at", -1)
        .to_list(length=100)
    )
    return {"reviews": [serialize_doc(d) for d in docs]}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_review(payload: ReviewCreate, current_user=Depends(get_current_user)):
    db = get_db()
    try:
        oid = to_object_id(payload.product_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid product ID.")

    product = await db.products.find_one({"_id": oid})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")

    user_id = str(current_user["_id"])
    has_rented = await db.bookings.find_one(
        {"customer_id": user_id, "product_id": payload.product_id}
    )

    doc = {
        "product_id": payload.product_id,
        "product_name": product["name"],
        "user_id": user_id,
        "user_name": current_user["name"],
        "rating": payload.rating,
        "title": sanitize_text(payload.title, 120),
        "comment": sanitize_text(payload.comment, 1000),
        "verified_rental": bool(has_rented),
        "created_at": datetime.now(timezone.utc),
    }

    res = await db.reviews.insert_one(doc)
    doc["_id"] = res.inserted_id

    # Recompute product average rating
    all_reviews = await db.reviews.find({"product_id": payload.product_id}).to_list(length=500)
    avg_rating = round(sum(r["rating"] for r in all_reviews) / len(all_reviews), 1)
    await db.products.update_one(
        {"_id": oid},
        {"$set": {"rating": avg_rating, "review_count": len(all_reviews)}},
    )
    await db_manager.persist_if_embedded()

    return {
        "message": "Review published! Thank you for sharing your rental experience.",
        "review": serialize_doc(doc),
        "new_rating": avg_rating,
        "review_count": len(all_reviews),
    }
