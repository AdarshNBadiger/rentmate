"""
Dedicated Admin Security & AES-256-GCM Encryption/Decryption Dashboard API
- Backend-only authorized encryption & decryption (admin role required).
- Unique 96-bit CSPRNG nonce and 128-bit GHASH authentication tag per operation.
- Stores ciphertext, nonce, and auth_tag properly in MongoDB `encrypted_records` collection.
- Logs every encrypt/decrypt/tamper event to `security_logs`.
- NEVER exposes encryption keys to the frontend.
"""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field

from app.core.crypto import (
    decrypt_aes256_gcm,
    encrypt_aes256_gcm,
    get_algorithm_info,
    sanitize_text,
)
from app.core.database import db_manager, get_db, serialize_doc, to_object_id
from app.core.deps import get_client_ip, require_roles
from app.core.security_log import log_security_event

router = APIRouter(prefix="/security", tags=["Security & Encryption"])


class EncryptRequest(BaseModel):
    plaintext: str = Field(..., min_length=1, max_length=10000)
    label: Optional[str] = Field(default="Manual Encryption Demo", max_length=120)
    associated_data: Optional[str] = Field(default=None, max_length=256)
    save_to_vault: bool = Field(default=True)


class DecryptRequest(BaseModel):
    ciphertext: str = Field(..., min_length=1)
    nonce: str = Field(..., min_length=1)
    auth_tag: str = Field(..., min_length=1)
    associated_data: Optional[str] = Field(default=None, max_length=256)
    record_id: Optional[str] = None


@router.get("/info")
async def security_algorithm_info(admin=Depends(require_roles("admin"))):
    db = get_db()
    total_logs = await db.security_logs.count_documents({})
    failed_events = await db.security_logs.count_documents({"status": {"$in": ["failure", "blocked"]}})
    vault_count = await db.encrypted_records.count_documents({})
    encrypted_users = await db.users.count_documents({"phone_encrypted": {"$ne": None}})

    return {
        "algorithm_info": get_algorithm_info(),
        "metrics": {
            "total_security_logs": total_logs,
            "blocked_or_failed_events": failed_events,
            "stored_encrypted_records": vault_count,
            "users_with_encrypted_pii": encrypted_users,
            "database_engine": db_manager.mode,
        },
    }


@router.post("/encrypt")
async def admin_encrypt(
    payload: EncryptRequest,
    request: Request,
    admin=Depends(require_roles("admin")),
):
    encrypted = encrypt_aes256_gcm(
        payload.plaintext,
        associated_data=payload.associated_data.strip() if payload.associated_data else None,
    )

    record_id = None
    if payload.save_to_vault:
        db = get_db()
        doc = {
            "label": sanitize_text(payload.label or "Admin Vault Payload", 120),
            "ciphertext": encrypted["ciphertext"],
            "nonce": encrypted["nonce"],
            "auth_tag": encrypted["auth_tag"],
            "algorithm": encrypted["algorithm"],
            "key_bits": encrypted["key_bits"],
            "nonce_bits": encrypted["nonce_bits"],
            "tag_bits": encrypted["tag_bits"],
            "aad_used": encrypted["aad_used"],
            "created_by": admin["email"],
            "created_at": datetime.now(timezone.utc),
        }
        res = await db.encrypted_records.insert_one(doc)
        record_id = str(res.inserted_id)
        await db_manager.persist_if_embedded()

    await log_security_event(
        action="AES_256_GCM_ENCRYPT",
        status="success",
        severity="info",
        user_id=str(admin["_id"]),
        user_email=admin["email"],
        ip_address=get_client_ip(request),
        details={
            "algorithm": "AES-256-GCM",
            "nonce_bits": 96,
            "tag_bits": 128,
            "saved_record_id": record_id,
            "plaintext_length": len(payload.plaintext),
        },
    )

    return {
        "status": "encrypted",
        "record_id": record_id,
        **encrypted,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.post("/decrypt")
async def admin_decrypt(
    payload: DecryptRequest,
    request: Request,
    admin=Depends(require_roles("admin")),
):
    ip = get_client_ip(request)
    try:
        plaintext = decrypt_aes256_gcm(
            ciphertext_b64=payload.ciphertext,
            nonce_b64=payload.nonce,
            auth_tag_b64=payload.auth_tag,
            associated_data=payload.associated_data.strip() if payload.associated_data else None,
        )
    except ValueError as exc:
        await log_security_event(
            action="AES_256_GCM_DECRYPT_INTEGRITY_FAILED",
            status="blocked",
            severity="critical",
            user_id=str(admin["_id"]),
            user_email=admin["email"],
            ip_address=ip,
            details={"reason": str(exc), "record_id": payload.record_id},
        )
        raise HTTPException(status_code=400, detail=str(exc))

    await log_security_event(
        action="AES_256_GCM_DECRYPT",
        status="success",
        severity="info",
        user_id=str(admin["_id"]),
        user_email=admin["email"],
        ip_address=ip,
        details={"algorithm": "AES-256-GCM", "auth_tag_verified": True, "record_id": payload.record_id},
    )

    return {
        "status": "decrypted_and_verified",
        "plaintext": plaintext,
        "algorithm": "AES-256-GCM",
        "integrity_verified": True,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/records")
async def list_encrypted_records(admin=Depends(require_roles("admin"))):
    db = get_db()
    docs = await db.encrypted_records.find({}).sort("created_at", -1).to_list(length=50)
    return {"records": [serialize_doc(d) for d in docs]}


@router.delete("/records/{record_id}")
async def delete_encrypted_record(
    record_id: str,
    admin=Depends(require_roles("admin")),
):
    db = get_db()
    try:
        oid = to_object_id(record_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid record ID.")
    await db.encrypted_records.delete_one({"_id": oid})
    await db_manager.persist_if_embedded()
    return {"message": "Encrypted record removed."}


@router.get("/logs")
async def list_security_logs(
    severity: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    limit: int = Query(default=100, ge=1, le=300),
    admin=Depends(require_roles("admin")),
):
    db = get_db()
    query = {}
    if severity and severity != "all":
        query["severity"] = severity
    if status_filter and status_filter != "all":
        query["status"] = status_filter

    docs = await db.security_logs.find(query).sort("created_at", -1).to_list(length=limit)
    return {"logs": [serialize_doc(d) for d in docs]}
