"""
RentMate MongoDB Database Manager
- Connects via Motor (AsyncIOMotorClient) to MongoDB Atlas or Local MongoDB.
- If no MongoDB server is currently running and ALLOW_EMBEDDED_DB_FALLBACK=true,
  transparently falls back to mongomock-motor WITH automatic JSON disk persistence
  (backend/data/rentmate_embedded_db.json) so all 9 collections persist across restarts!
"""

import json
import logging
import os
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, Optional

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import settings

logger = logging.getLogger("rentmate.db")

COLLECTIONS = [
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
    "revoked_tokens",
]


class _DBEncoder(json.JSONEncoder):
    def default(self, obj: Any) -> Any:
        if isinstance(obj, ObjectId):
            return {"$oid": str(obj)}
        if isinstance(obj, datetime):
            return {"$dt": obj.isoformat()}
        return super().default(obj)


def _decode_hook(obj: Dict[str, Any]) -> Any:
    if "$oid" in obj and len(obj) == 1:
        return ObjectId(obj["$oid"])
    if "$dt" in obj and len(obj) == 1:
        return datetime.fromisoformat(obj["$dt"])
    return obj


class DatabaseManager:
    def __init__(self) -> None:
        self.client: Optional[Any] = None
        self.db: Optional[Any] = None
        self.mode: str = "disconnected"  # "mongodb" | "embedded_mongo"
        # On Vercel/serverless, the root filesystem is read-only; use /tmp for embedded DB snapshot
        self._IS_SERVERLESS = os.getenv("VERCEL") == "1" or bool(os.getenv("AWS_EXECUTION_ENV"))
        if self._IS_SERVERLESS:
            self.snapshot_path: Path = Path("/tmp/rentmate_embedded_db.json")
        else:
            self.snapshot_path: Path = settings.DATA_DIR / "rentmate_embedded_db.json"

    async def connect(self) -> None:
        """Attempts real MongoDB (Atlas/local) first; falls back to persistent mongomock-motor if configured."""
        try:
            client = AsyncIOMotorClient(
                settings.MONGODB_URI,
                serverSelectionTimeoutMS=2500,
                connectTimeoutMS=2500,
            )
            await client.admin.command("ping")
            self.client = client
            self.db = client[settings.MONGODB_DB_NAME]
            self.mode = "mongodb"
            await self._ensure_indexes()
            logger.info("Connected to MongoDB (%s / db=%s)", settings.MONGODB_URI.split("@")[-1], settings.MONGODB_DB_NAME)
            return
        except Exception as exc:
            logger.warning("Could not reach MongoDB at configured URI: %s", exc)
            if not settings.ALLOW_EMBEDDED_DB_FALLBACK:
                raise RuntimeError("MongoDB connection failed and embedded fallback is disabled.") from exc

        # Fallback: mongomock-motor with automatic JSON disk persistence
        from mongomock_motor import AsyncMongoMockClient

        self.client = AsyncMongoMockClient()
        self.db = self.client[settings.MONGODB_DB_NAME]
        self.mode = "embedded_mongo"
        await self._load_snapshot()
        await self._ensure_indexes()
        logger.info(
            "Running in persistent MongoDB-compatible embedded mode (%s). "
            "Set MONGODB_URI to MongoDB Atlas or local mongod at any time.",
            self.snapshot_path,
        )

    async def _ensure_indexes(self) -> None:
        try:
            await self.db.users.create_index("email", unique=True)
            await self.db.categories.create_index("slug", unique=True)
            await self.db.products.create_index("category_slug")
            await self.db.products.create_index("seller_id")
            await self.db.bookings.create_index("customer_id")
            await self.db.bookings.create_index("product_id")
            await self.db.carts.create_index("user_id", unique=True)
            await self.db.wishlists.create_index("user_id", unique=True)
            await self.db.payments.create_index("user_id")
            await self.db.reviews.create_index("product_id")
            await self.db.security_logs.create_index("created_at")
        except Exception as exc:
            logger.debug("Index creation note: %s", exc)

    async def _load_snapshot(self) -> None:
        if not self.snapshot_path.exists():
            return
        try:
            raw = self.snapshot_path.read_text(encoding="utf-8")
            data = json.loads(raw, object_hook=_decode_hook)
            for col_name, docs in data.items():
                if docs:
                    await self.db[col_name].insert_many(docs)
            logger.info("Restored embedded database snapshot from %s", self.snapshot_path)
        except Exception as exc:
            logger.warning("Failed to restore embedded DB snapshot: %s", exc)

    async def persist_if_embedded(self) -> None:
        """Persists embedded MongoDB state to disk after writes."""
        if self.mode != "embedded_mongo" or self.db is None:
            return
        try:
            snapshot: Dict[str, Any] = {}
            for col_name in COLLECTIONS:
                docs = await self.db[col_name].find({}).to_list(length=50000)
                snapshot[col_name] = docs
            tmp_path = self.snapshot_path.with_suffix(".tmp")
            tmp_path.write_text(
                json.dumps(snapshot, cls=_DBEncoder, indent=2),
                encoding="utf-8",
            )
            tmp_path.replace(self.snapshot_path)
        except Exception as exc:
            logger.warning("Could not persist embedded DB snapshot: %s", exc)

    async def disconnect(self) -> None:
        await self.persist_if_embedded()
        if self.client is not None and hasattr(self.client, "close"):
            self.client.close()


db_manager = DatabaseManager()


def get_db():
    if db_manager.db is None:
        raise RuntimeError("Database is not initialized.")
    return db_manager.db


def serialize_doc(doc: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Converts MongoDB ObjectIds and datetimes into JSON-safe primitives."""
    if doc is None:
        return None
    out: Dict[str, Any] = {}
    for k, v in doc.items():
        key = "id" if k == "_id" else k
        if isinstance(v, ObjectId):
            out[key] = str(v)
        elif isinstance(v, datetime):
            out[key] = v.isoformat()
        elif isinstance(v, list):
            out[key] = [
                serialize_doc(item) if isinstance(item, dict)
                else str(item) if isinstance(item, ObjectId)
                else item.isoformat() if isinstance(item, datetime)
                else item
                for item in v
            ]
        elif isinstance(v, dict):
            out[key] = serialize_doc(v)
        else:
            out[key] = v
    return out


def to_object_id(id_str: str) -> ObjectId:
    try:
        return ObjectId(id_str)
    except Exception as exc:
        raise ValueError(f"Invalid ID format: {id_str}") from exc
