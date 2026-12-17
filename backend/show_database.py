r"""
RentMate MongoDB Database Viewer
Run from project root:
    .\backend\.venv\Scripts\python.exe backend\show_database.py
Shows all MongoDB collections, document counts, and sample records (including Argon2id hashes & AES-256-GCM encrypted PII).
"""

import asyncio
import json
import logging
import sys
from pathlib import Path

logging.disable(logging.WARNING)

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

from app.core.database import db_manager, serialize_doc

MAIN_COLLECTIONS = [
    "users",
    "products",
    "categories",
    "bookings",
    "carts",
    "wishlists",
    "payments",
    "reviews",
    "security_logs",
    "encrypted_records",
]


async def show_db():
    await db_manager.connect()
    db = db_manager.db

    print("=" * 68)
    print(f"  RENTMATE MONGODB DATABASE INSPECTOR  (mode: {db_manager.mode})")
    print("=" * 68)
    print("\n1. COLLECTIONS & DOCUMENT COUNTS:")
    print("-" * 45)
    for col in MAIN_COLLECTIONS:
        count = await db[col].count_documents({})
        print(f"  {col:<22} : {count} document(s)")

    print("\n2. SAMPLE USER RECORD (Proving Argon2id + AES-256-GCM at Rest):")
    print("-" * 68)
    user = await db.users.find_one({"role": "customer"})
    if user:
        u = serialize_doc(user)
        # Keep output clean and readable
        preview = {
            "id": u["id"],
            "name": u["name"],
            "email": u["email"],
            "role": u["role"],
            "password_hash": u.get("password_hash", "")[:52] + "...",
            "phone_encrypted": u.get("phone_encrypted"),
            "address_encrypted": u.get("address_encrypted"),
        }
        print(json.dumps(preview, indent=2))

    print("\n3. ALL 7 SEEDED CATEGORIES:")
    print("-" * 45)
    cats = await db.categories.find({}).sort("display_order", 1).to_list(length=50)
    for c in cats:
        print(f"  - {c['name']} ({c['slug']}) : {c.get('subtitle', '')}")

    print("\n4. RECENT BOOKINGS:")
    print("-" * 68)
    bookings = await db.bookings.find({}).sort("created_at", -1).limit(5).to_list(length=5)
    for b in bookings:
        print(
            f"  [{b['booking_code']}] {b['product_name'][:34]:<34} | "
            f"{b['start_date']} -> {b['end_date']} | Rs.{b['total_amount']} | {b['status'].upper()}"
        )

    print("\n5. RECENT SECURITY AUDIT LOGS (security_logs):")
    print("-" * 68)
    logs = await db.security_logs.find({}).sort("created_at", -1).limit(6).to_list(length=6)
    for lg in logs:
        print(
            f"  [{lg.get('severity','info').upper():<8}] {lg['action']:<34} | "
            f"{lg.get('status',''):<8} | {lg.get('user_email') or 'system'}"
        )

    print("\n" + "=" * 68)
    await db_manager.disconnect()


if __name__ == "__main__":
    asyncio.run(show_db())
