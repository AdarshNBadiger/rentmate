"""Security audit logger writing structured events to MongoDB `security_logs` collection."""

from datetime import datetime, timezone
from typing import Any, Dict, Optional

from app.core.database import db_manager, get_db


async def log_security_event(
    action: str,
    status: str = "success",
    severity: str = "info",
    user_id: Optional[str] = None,
    user_email: Optional[str] = None,
    ip_address: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
) -> None:
    try:
        db = get_db()
        doc = {
            "action": action,
            "status": status,  # success | failure | blocked
            "severity": severity,  # info | warning | critical
            "user_id": user_id,
            "user_email": user_email,
            "ip_address": ip_address or "127.0.0.1",
            "details": details or {},
            "created_at": datetime.now(timezone.utc),
        }
        await db.security_logs.insert_one(doc)
        await db_manager.persist_if_embedded()
    except Exception:
        # Never break primary request flow if logging fails
        pass
