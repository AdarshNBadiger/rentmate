"""Category Management Routes (Public read + Admin CRUD)."""

import re
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.core.crypto import sanitize_text, sanitize_url
from app.core.database import db_manager, get_db, serialize_doc, to_object_id
from app.core.deps import get_client_ip, require_roles
from app.core.security_log import log_security_event

router = APIRouter(prefix="/categories", tags=["Categories"])


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    subtitle: Optional[str] = Field(default="", max_length=120)
    description: Optional[str] = Field(default="", max_length=400)
    icon: Optional[str] = Field(default="Package", max_length=40)
    image: Optional[str] = Field(default="")


class CategoryUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=80)
    subtitle: Optional[str] = Field(default=None, max_length=120)
    description: Optional[str] = Field(default=None, max_length=400)
    icon: Optional[str] = Field(default=None, max_length=40)
    image: Optional[str] = Field(default=None)


def _slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower().strip()).strip("-")
    return slug or "category"


@router.get("")
async def list_categories():
    db = get_db()
    categories = await db.categories.find({}).sort("display_order", 1).to_list(length=100)
    result = []
    for cat in categories:
        c = serialize_doc(cat)
        c["product_count"] = await db.products.count_documents({"category_slug": c["slug"]})
        result.append(c)
    return {"categories": result}


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_category(
    payload: CategoryCreate,
    request: Request,
    admin=Depends(require_roles("admin")),
):
    db = get_db()
    name = sanitize_text(payload.name, 80)
    slug = _slugify(name)
    if await db.categories.find_one({"slug": slug}):
        raise HTTPException(status_code=409, detail="A category with this name already exists.")

    count = await db.categories.count_documents({})
    doc = {
        "name": name,
        "slug": slug,
        "subtitle": sanitize_text(payload.subtitle, 120),
        "description": sanitize_text(payload.description, 400),
        "icon": sanitize_text(payload.icon or "Package", 40),
        "image": sanitize_url(payload.image) or "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80",
        "display_order": count + 1,
        "created_at": datetime.now(timezone.utc),
    }
    res = await db.categories.insert_one(doc)
    doc["_id"] = res.inserted_id
    await db_manager.persist_if_embedded()
    await log_security_event(
        action="ADMIN_CATEGORY_CREATED",
        user_id=str(admin["_id"]),
        user_email=admin["email"],
        ip_address=get_client_ip(request),
        details={"category": name, "slug": slug},
    )
    return {"message": "Category created.", "category": serialize_doc(doc)}


@router.put("/{category_id}")
async def update_category(
    category_id: str,
    payload: CategoryUpdate,
    admin=Depends(require_roles("admin")),
):
    db = get_db()
    try:
        oid = to_object_id(category_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid category ID.")

    existing = await db.categories.find_one({"_id": oid})
    if not existing:
        raise HTTPException(status_code=404, detail="Category not found.")

    updates = {}
    if payload.name is not None:
        updates["name"] = sanitize_text(payload.name, 80)
    if payload.subtitle is not None:
        updates["subtitle"] = sanitize_text(payload.subtitle, 120)
    if payload.description is not None:
        updates["description"] = sanitize_text(payload.description, 400)
    if payload.icon is not None:
        updates["icon"] = sanitize_text(payload.icon, 40)
    if payload.image is not None:
        updates["image"] = sanitize_url(payload.image) or existing.get("image", "")

    if updates:
        await db.categories.update_one({"_id": oid}, {"$set": updates})
        if "name" in updates:
            await db.products.update_many(
                {"category_slug": existing["slug"]},
                {"$set": {"category_name": updates["name"]}},
            )
        await db_manager.persist_if_embedded()

    updated = await db.categories.find_one({"_id": oid})
    return {"message": "Category updated.", "category": serialize_doc(updated)}


@router.delete("/{category_id}")
async def delete_category(
    category_id: str,
    request: Request,
    admin=Depends(require_roles("admin")),
):
    db = get_db()
    try:
        oid = to_object_id(category_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid category ID.")

    existing = await db.categories.find_one({"_id": oid})
    if not existing:
        raise HTTPException(status_code=404, detail="Category not found.")

    await db.categories.delete_one({"_id": oid})
    await db_manager.persist_if_embedded()
    await log_security_event(
        action="ADMIN_CATEGORY_DELETED",
        user_id=str(admin["_id"]),
        user_email=admin["email"],
        ip_address=get_client_ip(request),
        details={"category": existing["name"]},
    )
    return {"message": "Category deleted."}
