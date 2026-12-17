"""Authentication, Authorization (RBAC), and Request Context Dependencies."""

from typing import Any, Dict, Optional

import jwt
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.crypto import decode_access_token, decrypt_field_if_present
from app.core.database import get_db, serialize_doc, to_object_id

bearer_scheme = HTTPBearer(auto_error=False)


def format_user_public(user_doc: Dict[str, Any], include_decrypted_pii: bool = False) -> Dict[str, Any]:
    """Formats a user document safely — NEVER returns password_hash or raw encryption keys."""
    data = serialize_doc(user_doc)
    out = {
        "id": data["id"],
        "name": data.get("name", ""),
        "email": data.get("email", ""),
        "role": data.get("role", "customer"),
        "is_active": data.get("is_active", True),
        "is_verified_seller": data.get("is_verified_seller", False),
        "avatar": data.get("avatar", ""),
        "city": data.get("city", ""),
        "business_name": data.get("business_name", ""),
        "pii_encrypted": bool(
            data.get("phone_encrypted")
            or data.get("address_encrypted")
            or data.get("gov_id_encrypted")
        ),
        "created_at": data.get("created_at"),
    }
    if include_decrypted_pii:
        out["phone"] = decrypt_field_if_present(user_doc.get("phone_encrypted"))
        out["address"] = decrypt_field_if_present(user_doc.get("address_encrypted"))
        out["gov_id"] = decrypt_field_if_present(user_doc.get("gov_id_encrypted"))
    return out


def _extract_token(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials],
) -> Optional[str]:
    if credentials and credentials.credentials:
        return credentials.credentials
    cookie_token = request.cookies.get("rm_access_token")
    if cookie_token:
        return cookie_token
    return None


async def get_current_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> Dict[str, Any]:
    token = _extract_token(request, credentials)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please log in.",
        )

    try:
        payload = decode_access_token(token)
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session has expired. Please log in again.",
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        )

    db = get_db()
    jti = payload.get("jti")
    if jti:
        revoked = await db.revoked_tokens.find_one({"jti": jti})
        if revoked:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session has been logged out. Please log in again.",
            )

    user_id = payload.get("sub")
    try:
        oid = to_object_id(user_id)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token subject.")

    user = await db.users.find_one({"_id": oid})
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account not found.")
    if not user.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been suspended. Contact RentMate support.",
        )

    user["_token_jti"] = jti
    return user


async def get_optional_user(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> Optional[Dict[str, Any]]:
    token = _extract_token(request, credentials)
    if not token:
        return None
    try:
        return await get_current_user(request, credentials)
    except HTTPException:
        return None


def require_roles(*allowed_roles: str):
    async def role_checker(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
        if user.get("role") not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Required role: {', '.join(allowed_roles)}.",
            )
        return user

    return role_checker


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "127.0.0.1"
