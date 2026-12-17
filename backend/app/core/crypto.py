"""
RentMate Cryptographic & Input Security Module
- AES-256-GCM authenticated encryption (unique 96-bit CSPRNG nonce + 128-bit auth tag)
- Argon2id password hashing (memory-hard, one-way, never decrypted)
- JWT signing and verification
- Input sanitization against XSS and NoSQL injection
"""

import base64
import hashlib
import html
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import settings

# Argon2id Password Hasher (OWASP recommended parameters)
_password_hasher = PasswordHasher(
    time_cost=3,
    memory_cost=65536,  # 64 MiB
    parallelism=2,
    hash_len=32,
    salt_len=16,
)


def _derive_aes_256_key() -> bytes:
    """
    Returns a strict 32-byte (256-bit) key derived from the environment variable AES_MASTER_KEY.
    Never exposed to any frontend code or API response.
    """
    raw = settings.AES_MASTER_KEY.strip()
    try:
        key_bytes = bytes.fromhex(raw)
        if len(key_bytes) == 32:
            return key_bytes
    except ValueError:
        pass
    # Deterministic 256-bit key derivation via SHA-256 if non-hex secret string is provided
    return hashlib.sha256(raw.encode("utf-8")).digest()


_AES_KEY: bytes = _derive_aes_256_key()
_AES_GCM = AESGCM(_AES_KEY)
NONCE_BYTES = 12  # 96-bit nonce (NIST SP 800-38D recommendation for AES-GCM)
AUTH_TAG_BYTES = 16  # 128-bit GHASH authentication tag


# ---------------------------------------------------------------------------
# AES-256-GCM Authenticated Encryption & Decryption (Backend-Only)
# ---------------------------------------------------------------------------
def encrypt_aes256_gcm(plaintext: str, associated_data: Optional[str] = None) -> Dict[str, Any]:
    """
    Encrypts plaintext with AES-256-GCM using a fresh 96-bit CSPRNG nonce.
    Separates ciphertext and 128-bit authentication tag for explicit storage & auditability.
    """
    if plaintext is None:
        plaintext = ""
    if not isinstance(plaintext, str):
        plaintext = str(plaintext)

    nonce = os.urandom(NONCE_BYTES)
    aad = associated_data.encode("utf-8") if associated_data else None
    combined = _AES_GCM.encrypt(nonce, plaintext.encode("utf-8"), aad)

    # cryptography's AESGCM returns ciphertext || 16-byte authentication tag
    ciphertext = combined[:-AUTH_TAG_BYTES]
    auth_tag = combined[-AUTH_TAG_BYTES:]

    return {
        "ciphertext": base64.b64encode(ciphertext).decode("ascii"),
        "nonce": base64.b64encode(nonce).decode("ascii"),
        "auth_tag": base64.b64encode(auth_tag).decode("ascii"),
        "algorithm": "AES-256-GCM",
        "key_bits": 256,
        "nonce_bits": NONCE_BYTES * 8,
        "tag_bits": AUTH_TAG_BYTES * 8,
        "aad_used": bool(associated_data),
    }


def decrypt_aes256_gcm(
    ciphertext_b64: str,
    nonce_b64: str,
    auth_tag_b64: str,
    associated_data: Optional[str] = None,
) -> str:
    """
    Decrypts and verifies authenticity of an AES-256-GCM payload.
    Raises ValueError if the data, nonce, or authentication tag has been tampered with.
    """
    try:
        ciphertext = base64.b64decode(ciphertext_b64.strip(), validate=True)
        nonce = base64.b64decode(nonce_b64.strip(), validate=True)
        auth_tag = base64.b64decode(auth_tag_b64.strip(), validate=True)
    except Exception as exc:
        raise ValueError("Invalid Base64 encoding for ciphertext, nonce, or auth_tag.") from exc

    if len(nonce) != NONCE_BYTES:
        raise ValueError(f"Invalid nonce length: expected {NONCE_BYTES} bytes (96 bits).")
    if len(auth_tag) != AUTH_TAG_BYTES:
        raise ValueError(f"Invalid auth tag length: expected {AUTH_TAG_BYTES} bytes (128 bits).")

    aad = associated_data.encode("utf-8") if associated_data else None
    try:
        plaintext_bytes = _AES_GCM.decrypt(nonce, ciphertext + auth_tag, aad)
        return plaintext_bytes.decode("utf-8")
    except InvalidTag as exc:
        raise ValueError(
            "Authentication failed: ciphertext, nonce, or auth tag is corrupted or tampered."
        ) from exc


def encrypt_field_if_present(value: Optional[str]) -> Optional[Dict[str, Any]]:
    if value is None or str(value).strip() == "":
        return None
    return encrypt_aes256_gcm(str(value).strip())


def decrypt_field_if_present(encrypted_obj: Optional[Dict[str, Any]]) -> str:
    if not encrypted_obj or not isinstance(encrypted_obj, dict):
        return ""
    try:
        return decrypt_aes256_gcm(
            encrypted_obj["ciphertext"],
            encrypted_obj["nonce"],
            encrypted_obj["auth_tag"],
        )
    except Exception:
        return ""


def get_algorithm_info() -> Dict[str, Any]:
    """Safe, public metadata describing RentMate's cryptographic posture (NO keys exposed)."""
    return {
        "symmetric_cipher": "AES-256-GCM (Galois/Counter Mode — AEAD)",
        "key_size_bits": 256,
        "nonce_size_bits": NONCE_BYTES * 8,
        "auth_tag_size_bits": AUTH_TAG_BYTES * 8,
        "nonce_generation": "Per-operation CSPRNG via os.urandom(12)",
        "password_hashing": "Argon2id (64 MiB memory, 3 iterations, 2 threads, 128-bit random salt)",
        "session_tokens": f"JWT ({settings.JWT_ALGORITHM}) with expiry & server-side revocation",
        "key_management": "Backend environment variable isolated — zero keys shipped to frontend",
        "pii_protection": "User phone, residential address, and government ID encrypted at rest in MongoDB",
        "tamper_detection": "128-bit GHASH tag verifies integrity & authenticity on every decryption",
    }


# ---------------------------------------------------------------------------
# Argon2id One-Way Password Hashing
# ---------------------------------------------------------------------------
def hash_password(password: str) -> str:
    return _password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _password_hasher.verify(password_hash, password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


# ---------------------------------------------------------------------------
# JWT Token Creation & Validation
# ---------------------------------------------------------------------------
def create_access_token(user_id: str, email: str, role: str) -> Dict[str, Any]:
    jti = secrets.token_hex(16)
    now = datetime.now(timezone.utc)
    exp = now + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return {"access_token": token, "jti": jti, "expires_at": exp.isoformat()}


def decode_access_token(token: str) -> Dict[str, Any]:
    return jwt.decode(
        token,
        settings.JWT_SECRET_KEY,
        algorithms=[settings.JWT_ALGORITHM],
    )


def generate_csrf_token() -> str:
    return secrets.token_urlsafe(32)


def generate_reset_token() -> str:
    return secrets.token_urlsafe(24)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


# ---------------------------------------------------------------------------
# Input Sanitization (XSS & NoSQL Injection Protection)
# ---------------------------------------------------------------------------
_SCRIPT_TAG_RE = re.compile(r"<\s*script[^>]*>.*?<\s*/\s*script\s*>", re.IGNORECASE | re.DOTALL)
_HTML_TAG_RE = re.compile(r"<[^>]+>")
_JS_PROTO_RE = re.compile(r"javascript\s*:", re.IGNORECASE)


def sanitize_text(value: Optional[str], max_length: int = 2000) -> str:
    """Strips script blocks, HTML tags, javascript: URIs, and trims length safely."""
    if value is None:
        return ""
    cleaned = str(value).strip()
    cleaned = _SCRIPT_TAG_RE.sub("", cleaned)
    cleaned = _HTML_TAG_RE.sub("", cleaned)
    cleaned = _JS_PROTO_RE.sub("", cleaned)
    cleaned = html.unescape(cleaned)
    # Re-strip any tags revealed after unescaping
    cleaned = _HTML_TAG_RE.sub("", cleaned)
    return cleaned[:max_length].strip()


def sanitize_url(url: Optional[str]) -> str:
    if not url:
        return ""
    cleaned = str(url).strip()
    if cleaned.startswith(("http://", "https://", "/uploads/", "/")):
        if _JS_PROTO_RE.search(cleaned):
            return ""
        return cleaned[:1000]
    return ""


def sanitize_mongo_value(val: Any) -> Any:
    """Prevents MongoDB operator injection ($gt, $ne, $where, etc.) in untrusted payloads."""
    if isinstance(val, dict):
        return {
            k: sanitize_mongo_value(v)
            for k, v in val.items()
            if not str(k).startswith("$") and "." not in str(k)
        }
    if isinstance(val, list):
        return [sanitize_mongo_value(item) for item in val]
    return val
