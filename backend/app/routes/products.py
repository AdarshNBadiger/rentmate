"""Product Listing, Search, Filtering, Seller CRUD, and Image Upload (Cloudinary + local fallback)."""

import re
import secrets
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from pydantic import BaseModel, Field

from app.core.config import settings
from app.core.crypto import sanitize_text, sanitize_url
from app.core.database import db_manager, get_db, serialize_doc, to_object_id
from app.core.deps import get_client_ip, get_current_user, require_roles
from app.core.security_log import log_security_event

router = APIRouter(prefix="/products", tags=["Products"])

ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB


class ProductCreate(BaseModel):
    name: str = Field(..., min_length=3, max_length=160)
    brand: Optional[str] = Field(default="", max_length=80)
    category_slug: str = Field(..., min_length=2, max_length=80)
    description: str = Field(..., min_length=10, max_length=3000)
    specs: Optional[Dict[str, str]] = Field(default_factory=dict)
    images: List[str] = Field(default_factory=list)
    price_daily: float = Field(..., gt=0)
    price_weekly: float = Field(..., gt=0)
    price_monthly: float = Field(..., gt=0)
    original_daily: Optional[float] = Field(default=None)
    security_deposit: float = Field(..., ge=0)
    stock_count: int = Field(default=1, ge=1, le=500)
    location: str = Field(default="Bengaluru", max_length=100)
    is_available: bool = Field(default=True)
    is_best_deal: bool = Field(default=False)
    is_trending: bool = Field(default=False)


class ProductUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=3, max_length=160)
    brand: Optional[str] = Field(default=None, max_length=80)
    category_slug: Optional[str] = Field(default=None, min_length=2, max_length=80)
    description: Optional[str] = Field(default=None, min_length=10, max_length=3000)
    specs: Optional[Dict[str, str]] = None
    images: Optional[List[str]] = None
    price_daily: Optional[float] = Field(default=None, gt=0)
    price_weekly: Optional[float] = Field(default=None, gt=0)
    price_monthly: Optional[float] = Field(default=None, gt=0)
    original_daily: Optional[float] = None
    security_deposit: Optional[float] = Field(default=None, ge=0)
    stock_count: Optional[int] = Field(default=None, ge=1, le=500)
    location: Optional[str] = Field(default=None, max_length=100)
    is_available: Optional[bool] = None
    is_best_deal: Optional[bool] = None
    is_trending: Optional[bool] = None
    is_recommended: Optional[bool] = None


@router.get("")
async def list_products(
    search: Optional[str] = Query(default=None, max_length=120),
    category: Optional[str] = Query(default=None, max_length=80),
    location: Optional[str] = Query(default=None, max_length=80),
    min_price: Optional[float] = Query(default=None, ge=0),
    max_price: Optional[float] = Query(default=None, ge=0),
    available_only: bool = Query(default=False),
    trending: Optional[bool] = Query(default=None),
    recommended: Optional[bool] = Query(default=None),
    deals: Optional[bool] = Query(default=None),
    seller_id: Optional[str] = Query(default=None),
    sort: str = Query(default="featured"),
    limit: int = Query(default=50, ge=1, le=100),
):
    db = get_db()
    query = {}

    if category and category != "all":
        query["category_slug"] = sanitize_text(category, 80)
    if location:
        query["location"] = {"$regex": re.escape(sanitize_text(location, 80)), "$options": "i"}
    if available_only:
        query["is_available"] = True
    if trending is True:
        query["is_trending"] = True
    if recommended is True:
        query["is_recommended"] = True
    if deals is True:
        query["is_best_deal"] = True
    if seller_id:
        query["seller_id"] = sanitize_text(seller_id, 64)

    if min_price is not None or max_price is not None:
        price_filter = {}
        if min_price is not None:
            price_filter["$gte"] = min_price
        if max_price is not None:
            price_filter["$lte"] = max_price
        query["price_daily"] = price_filter

    if search and search.strip():
        escaped = re.escape(sanitize_text(search, 120))
        query["$or"] = [
            {"name": {"$regex": escaped, "$options": "i"}},
            {"brand": {"$regex": escaped, "$options": "i"}},
            {"description": {"$regex": escaped, "$options": "i"}},
            {"category_name": {"$regex": escaped, "$options": "i"}},
            {"location": {"$regex": escaped, "$options": "i"}},
        ]

    sort_spec = [("created_at", -1)]
    if sort == "price_asc":
        sort_spec = [("price_daily", 1)]
    elif sort == "price_desc":
        sort_spec = [("price_daily", -1)]
    elif sort == "rating":
        sort_spec = [("rating", -1)]
    elif sort == "newest":
        sort_spec = [("created_at", -1)]
    elif sort == "discount":
        sort_spec = [("discount_percent", -1)]
    else:
        sort_spec = [("is_trending", -1), ("rating", -1), ("created_at", -1)]

    docs = await db.products.find(query).sort(sort_spec).to_list(length=limit)
    return {
        "products": [serialize_doc(d) for d in docs],
        "total": len(docs),
    }


@router.get("/homepage/sections")
async def homepage_sections():
    """Single aggregated endpoint for fast Flipkart-style homepage rendering."""
    db = get_db()
    categories = await db.categories.find({}).sort("display_order", 1).to_list(length=20)
    trending = await db.products.find({"is_trending": True}).sort("rating", -1).to_list(length=8)
    recommended = await db.products.find({"is_recommended": True}).sort("rating", -1).to_list(length=8)
    best_deals = await db.products.find({"is_best_deal": True}).sort("discount_percent", -1).to_list(length=8)
    recent = await db.products.find({}).sort("created_at", -1).to_list(length=8)
    reviews = await db.reviews.find({}).sort("created_at", -1).to_list(length=6)

    cat_out = []
    for c in categories:
        sc = serialize_doc(c)
        sc["product_count"] = await db.products.count_documents({"category_slug": sc["slug"]})
        cat_out.append(sc)

    return {
        "categories": cat_out,
        "trending": [serialize_doc(d) for d in trending],
        "recommended": [serialize_doc(d) for d in recommended],
        "best_deals": [serialize_doc(d) for d in best_deals],
        "recently_added": [serialize_doc(d) for d in recent],
        "customer_reviews": [serialize_doc(r) for r in reviews],
    }


@router.get("/seller/mine")
async def my_seller_products(current_user=Depends(require_roles("seller", "admin"))):
    db = get_db()
    docs = (
        await db.products.find({"seller_id": str(current_user["_id"])})
        .sort("created_at", -1)
        .to_list(length=200)
    )
    return {"products": [serialize_doc(d) for d in docs]}


@router.get("/{product_id}")
async def get_product_detail(product_id: str):
    db = get_db()
    try:
        oid = to_object_id(product_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid product ID.")

    product = await db.products.find_one({"_id": oid})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")

    reviews = (
        await db.reviews.find({"product_id": product_id})
        .sort("created_at", -1)
        .to_list(length=50)
    )
    # Active/confirmed bookings to help user see booked date ranges
    active_bookings = await db.bookings.find(
        {"product_id": product_id, "status": {"$in": ["pending", "confirmed", "active"]}}
    ).to_list(length=50)

    booked_ranges = [
        {"start_date": b["start_date"], "end_date": b["end_date"], "status": b["status"]}
        for b in active_bookings
    ]

    similar = (
        await db.products.find(
            {"category_slug": product["category_slug"], "_id": {"$ne": oid}}
        )
        .limit(4)
        .to_list(length=4)
    )

    seller_info = {
        "id": product.get("seller_id", ""),
        "name": product.get("seller_name", "Verified RentMate Partner"),
        "verified": product.get("seller_verified", True),
        "location": product.get("location", "India"),
    }
    try:
        seller_doc = await db.users.find_one({"_id": to_object_id(product["seller_id"])})
        if seller_doc:
            seller_info["owner_name"] = seller_doc.get("name", seller_info["name"])
            seller_info["city"] = seller_doc.get("city", product.get("location", ""))
            seller_info["verified"] = seller_doc.get("is_verified_seller", True)
    except Exception:
        pass

    return {
        "product": serialize_doc(product),
        "owner": seller_info,
        "reviews": [serialize_doc(r) for r in reviews],
        "booked_ranges": booked_ranges,
        "similar_products": [serialize_doc(s) for s in similar],
    }


@router.post("/upload-image")
async def upload_product_image(
    file: UploadFile = File(...),
    current_user=Depends(require_roles("seller", "admin")),
):
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Please upload JPEG, PNG, WebP, or GIF.",
        )

    content = await file.read()
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=400, detail="Image size exceeds 5MB limit.")

    # Use Cloudinary when configured in .env
    if settings.cloudinary_enabled:
        try:
            import cloudinary
            import cloudinary.uploader

            cloudinary.config(
                cloud_name=settings.CLOUDINARY_CLOUD_NAME,
                api_key=settings.CLOUDINARY_API_KEY,
                api_secret=settings.CLOUDINARY_API_SECRET,
                secure=True,
            )
            upload_res = cloudinary.uploader.upload(
                content,
                folder="rentmate/products",
                resource_type="image",
            )
            return {
                "url": upload_res["secure_url"],
                "storage": "cloudinary",
            }
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Cloudinary upload failed: {exc}")

    # Local static upload fallback (served at /uploads/<filename>)
    ext = Path(file.filename or "image.jpg").suffix.lower()
    if ext not in {".jpg", ".jpeg", ".png", ".webp", ".gif"}:
        ext = ".jpg"
    filename = f"rm_{secrets.token_hex(10)}{ext}"
    dest = settings.UPLOAD_DIR / filename
    dest.write_bytes(content)
    return {
        "url": f"/uploads/{filename}",
        "storage": "local",
    }


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_product(
    payload: ProductCreate,
    request: Request,
    current_user=Depends(require_roles("seller", "admin")),
):
    db = get_db()
    cat = await db.categories.find_one({"slug": payload.category_slug})
    if not cat:
        raise HTTPException(status_code=400, detail="Selected category does not exist.")

    clean_images = [sanitize_url(u) for u in payload.images if sanitize_url(u)]
    if not clean_images:
        clean_images = [cat.get("image", "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80")]

    clean_specs = {
        sanitize_text(k, 60): sanitize_text(v, 200)
        for k, v in (payload.specs or {}).items()
        if sanitize_text(k, 60)
    }

    orig = payload.original_daily if (payload.original_daily and payload.original_daily > payload.price_daily) else round(payload.price_daily * 1.25)
    discount = max(0, min(80, round(((orig - payload.price_daily) / orig) * 100))) if orig > 0 else 0

    doc = {
        "name": sanitize_text(payload.name, 160),
        "brand": sanitize_text(payload.brand, 80) or "RentMate Partner",
        "category_slug": cat["slug"],
        "category_name": cat["name"],
        "description": sanitize_text(payload.description, 3000),
        "specs": clean_specs,
        "images": clean_images,
        "price_daily": round(payload.price_daily, 2),
        "price_weekly": round(payload.price_weekly, 2),
        "price_monthly": round(payload.price_monthly, 2),
        "original_daily": round(orig, 2),
        "security_deposit": round(payload.security_deposit, 2),
        "stock_count": payload.stock_count,
        "location": sanitize_text(payload.location, 100),
        "is_available": payload.is_available,
        "seller_id": str(current_user["_id"]),
        "seller_name": current_user.get("business_name") or current_user.get("name"),
        "seller_verified": current_user.get("is_verified_seller", True),
        "rating": 4.8,
        "review_count": 0,
        "is_trending": payload.is_trending if current_user["role"] == "admin" else False,
        "is_recommended": True,
        "is_best_deal": payload.is_best_deal or discount >= 25,
        "discount_percent": discount,
        "created_at": datetime.now(timezone.utc),
    }

    res = await db.products.insert_one(doc)
    doc["_id"] = res.inserted_id
    await db_manager.persist_if_embedded()
    await log_security_event(
        action="PRODUCT_CREATED",
        user_id=str(current_user["_id"]),
        user_email=current_user["email"],
        ip_address=get_client_ip(request),
        details={"product_id": str(res.inserted_id), "name": doc["name"]},
    )
    return {"message": "Product listed successfully!", "product": serialize_doc(doc)}


@router.put("/{product_id}")
async def update_product(
    product_id: str,
    payload: ProductUpdate,
    request: Request,
    current_user=Depends(require_roles("seller", "admin")),
):
    db = get_db()
    try:
        oid = to_object_id(product_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid product ID.")

    product = await db.products.find_one({"_id": oid})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")

    if current_user["role"] != "admin" and product.get("seller_id") != str(current_user["_id"]):
        raise HTTPException(status_code=403, detail="You can only edit your own rental products.")

    updates = {}
    if payload.name is not None:
        updates["name"] = sanitize_text(payload.name, 160)
    if payload.brand is not None:
        updates["brand"] = sanitize_text(payload.brand, 80)
    if payload.category_slug is not None:
        cat = await db.categories.find_one({"slug": payload.category_slug})
        if not cat:
            raise HTTPException(status_code=400, detail="Invalid category.")
        updates["category_slug"] = cat["slug"]
        updates["category_name"] = cat["name"]
    if payload.description is not None:
        updates["description"] = sanitize_text(payload.description, 3000)
    if payload.specs is not None:
        updates["specs"] = {
            sanitize_text(k, 60): sanitize_text(v, 200)
            for k, v in payload.specs.items()
            if sanitize_text(k, 60)
        }
    if payload.images is not None:
        clean_imgs = [sanitize_url(u) for u in payload.images if sanitize_url(u)]
        if clean_imgs:
            updates["images"] = clean_imgs
    if payload.price_daily is not None:
        updates["price_daily"] = round(payload.price_daily, 2)
    if payload.price_weekly is not None:
        updates["price_weekly"] = round(payload.price_weekly, 2)
    if payload.price_monthly is not None:
        updates["price_monthly"] = round(payload.price_monthly, 2)
    if payload.original_daily is not None:
        updates["original_daily"] = round(payload.original_daily, 2)
    if payload.security_deposit is not None:
        updates["security_deposit"] = round(payload.security_deposit, 2)
    if payload.stock_count is not None:
        updates["stock_count"] = payload.stock_count
    if payload.location is not None:
        updates["location"] = sanitize_text(payload.location, 100)
    if payload.is_available is not None:
        updates["is_available"] = payload.is_available
    if payload.is_best_deal is not None:
        updates["is_best_deal"] = payload.is_best_deal
    if payload.is_trending is not None and current_user["role"] == "admin":
        updates["is_trending"] = payload.is_trending
    if payload.is_recommended is not None and current_user["role"] == "admin":
        updates["is_recommended"] = payload.is_recommended

    if "price_daily" in updates or "original_daily" in updates:
        daily = updates.get("price_daily", product["price_daily"])
        orig = updates.get("original_daily", product.get("original_daily", daily * 1.25))
        if orig and orig > daily:
            updates["discount_percent"] = max(0, min(80, round(((orig - daily) / orig) * 100)))

    if updates:
        updates["updated_at"] = datetime.now(timezone.utc)
        await db.products.update_one({"_id": oid}, {"$set": updates})
        await db_manager.persist_if_embedded()

    updated = await db.products.find_one({"_id": oid})
    await log_security_event(
        action="PRODUCT_UPDATED",
        user_id=str(current_user["_id"]),
        user_email=current_user["email"],
        ip_address=get_client_ip(request),
        details={"product_id": product_id},
    )
    return {"message": "Product updated successfully.", "product": serialize_doc(updated)}


@router.delete("/{product_id}")
async def delete_product(
    product_id: str,
    request: Request,
    current_user=Depends(require_roles("seller", "admin")),
):
    db = get_db()
    try:
        oid = to_object_id(product_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid product ID.")

    product = await db.products.find_one({"_id": oid})
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")

    if current_user["role"] != "admin" and product.get("seller_id") != str(current_user["_id"]):
        raise HTTPException(status_code=403, detail="You can only delete your own rental products.")

    await db.products.delete_one({"_id": oid})
    await db_manager.persist_if_embedded()
    await log_security_event(
        action="PRODUCT_DELETED",
        user_id=str(current_user["_id"]),
        user_email=current_user["email"],
        ip_address=get_client_ip(request),
        details={"product_id": product_id, "name": product.get("name")},
    )
    return {"message": "Product deleted successfully."}
