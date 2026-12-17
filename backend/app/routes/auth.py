"""Authentication, Registration, Profile (AES-256-GCM encrypted PII), Password Reset, and Role Upgrade Routes."""

from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr, Field

from app.core.config import settings
from app.core.crypto import (
    create_access_token,
    encrypt_field_if_present,
    generate_csrf_token,
    generate_reset_token,
    hash_password,
    hash_token,
    sanitize_text,
    verify_password,
)
from app.core.database import db_manager, get_db
from app.core.deps import format_user_public, get_client_ip, get_current_user
from app.core.security_log import log_security_event

router = APIRouter(prefix="/auth", tags=["Authentication"])


class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(default="customer")
    phone: Optional[str] = Field(default="", max_length=30)
    city: Optional[str] = Field(default="", max_length=80)
    address: Optional[str] = Field(default="", max_length=300)
    business_name: Optional[str] = Field(default="", max_length=120)
    gov_id: Optional[str] = Field(default="", max_length=60)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class ProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    phone: Optional[str] = Field(default=None, max_length=30)
    city: Optional[str] = Field(default=None, max_length=80)
    address: Optional[str] = Field(default=None, max_length=300)
    business_name: Optional[str] = Field(default=None, max_length=120)
    gov_id: Optional[str] = Field(default=None, max_length=60)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=6, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    reset_token: str = Field(..., min_length=8)
    new_password: str = Field(..., min_length=6, max_length=128)


class BecomeSellerRequest(BaseModel):
    business_name: str = Field(..., min_length=2, max_length=120)
    city: str = Field(..., min_length=2, max_length=80)
    phone: Optional[str] = Field(default=None, max_length=30)
    gov_id: Optional[str] = Field(default=None, max_length=60)


def _set_auth_cookies(response: Response, token: str, csrf_token: str) -> None:
    is_prod = settings.APP_ENV == "production"
    response.set_cookie(
        key="rm_access_token",
        value=token,
        httponly=True,
        secure=is_prod,
        samesite="lax",
        max_age=settings.JWT_EXPIRE_MINUTES * 60,
    )
    response.set_cookie(
        key="rm_csrf_token",
        value=csrf_token,
        httponly=False,
        secure=is_prod,
        samesite="lax",
        max_age=settings.JWT_EXPIRE_MINUTES * 60,
    )


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, request: Request, response: Response):
    db = get_db()
    email = payload.email.strip().lower()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    role = payload.role.lower().strip()
    if role not in ("customer", "seller"):
        role = "customer"

    now = datetime.now(timezone.utc)
    user_doc = {
        "name": sanitize_text(payload.name, 100),
        "email": email,
        "password_hash": hash_password(payload.password),
        "role": role,
        "is_active": True,
        "is_verified_seller": role == "seller",
        "city": sanitize_text(payload.city, 80),
        "business_name": sanitize_text(payload.business_name, 120) if role == "seller" else "",
        "phone_encrypted": encrypt_field_if_present(sanitize_text(payload.phone, 30)),
        "address_encrypted": encrypt_field_if_present(sanitize_text(payload.address, 300)),
        "gov_id_encrypted": encrypt_field_if_present(sanitize_text(payload.gov_id, 60)),
        "created_at": now,
    }

    result = await db.users.insert_one(user_doc)
    user_doc["_id"] = result.inserted_id
    user_id = str(result.inserted_id)

    token_info = create_access_token(user_id=user_id, email=email, role=role)
    csrf = generate_csrf_token()
    _set_auth_cookies(response, token_info["access_token"], csrf)

    await db_manager.persist_if_embedded()
    await log_security_event(
        action="USER_REGISTERED",
        status="success",
        severity="info",
        user_id=user_id,
        user_email=email,
        ip_address=get_client_ip(request),
        details={"role": role, "password_hash": "Argon2id", "pii_encrypted": True},
    )

    return {
        "message": "Account created successfully.",
        "access_token": token_info["access_token"],
        "csrf_token": csrf,
        "user": format_user_public(user_doc, include_decrypted_pii=True),
    }


@router.post("/login")
async def login(payload: LoginRequest, request: Request, response: Response):
    db = get_db()
    email = payload.email.strip().lower()
    ip = get_client_ip(request)
    user = await db.users.find_one({"email": email})

    if not user or not verify_password(payload.password, user.get("password_hash", "")):
        await log_security_event(
            action="LOGIN_FAILED",
            status="failure",
            severity="warning",
            user_email=email,
            ip_address=ip,
            details={"reason": "Invalid email or password"},
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.get("is_active", True):
        await log_security_event(
            action="LOGIN_BLOCKED_SUSPENDED",
            status="blocked",
            severity="warning",
            user_id=str(user["_id"]),
            user_email=email,
            ip_address=ip,
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended. Contact support.",
        )

    user_id = str(user["_id"])
    token_info = create_access_token(user_id=user_id, email=email, role=user["role"])
    csrf = generate_csrf_token()
    _set_auth_cookies(response, token_info["access_token"], csrf)

    await log_security_event(
        action="USER_LOGIN",
        status="success",
        severity="info",
        user_id=user_id,
        user_email=email,
        ip_address=ip,
        details={"role": user["role"]},
    )

    return {
        "message": "Logged in successfully.",
        "access_token": token_info["access_token"],
        "csrf_token": csrf,
        "user": format_user_public(user, include_decrypted_pii=True),
    }


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    current_user=Depends(get_current_user),
):
    db = get_db()
    jti = current_user.get("_token_jti")
    if jti:
        await db.revoked_tokens.insert_one(
            {"jti": jti, "revoked_at": datetime.now(timezone.utc)}
        )
        await db_manager.persist_if_embedded()

    response.delete_cookie("rm_access_token")
    response.delete_cookie("rm_csrf_token")

    await log_security_event(
        action="USER_LOGOUT",
        status="success",
        severity="info",
        user_id=str(current_user["_id"]),
        user_email=current_user["email"],
        ip_address=get_client_ip(request),
    )
    return {"message": "Logged out successfully."}


@router.get("/me")
async def get_me(current_user=Depends(get_current_user)):
    return {"user": format_user_public(current_user, include_decrypted_pii=True)}


@router.put("/profile")
async def update_profile(
    payload: ProfileUpdateRequest,
    request: Request,
    current_user=Depends(get_current_user),
):
    db = get_db()
    updates = {}
    encrypted_fields_updated = []

    if payload.name is not None:
        updates["name"] = sanitize_text(payload.name, 100)
    if payload.city is not None:
        updates["city"] = sanitize_text(payload.city, 80)
    if payload.business_name is not None:
        updates["business_name"] = sanitize_text(payload.business_name, 120)
    if payload.phone is not None:
        updates["phone_encrypted"] = encrypt_field_if_present(sanitize_text(payload.phone, 30))
        encrypted_fields_updated.append("phone")
    if payload.address is not None:
        updates["address_encrypted"] = encrypt_field_if_present(sanitize_text(payload.address, 300))
        encrypted_fields_updated.append("address")
    if payload.gov_id is not None:
        updates["gov_id_encrypted"] = encrypt_field_if_present(sanitize_text(payload.gov_id, 60))
        encrypted_fields_updated.append("gov_id")

    if updates:
        updates["updated_at"] = datetime.now(timezone.utc)
        await db.users.update_one({"_id": current_user["_id"]}, {"$set": updates})
        await db_manager.persist_if_embedded()

    updated = await db.users.find_one({"_id": current_user["_id"]})
    await log_security_event(
        action="PROFILE_UPDATED",
        status="success",
        severity="info",
        user_id=str(current_user["_id"]),
        user_email=current_user["email"],
        ip_address=get_client_ip(request),
        details={"encrypted_fields_updated": encrypted_fields_updated, "cipher": "AES-256-GCM"},
    )
    return {
        "message": "Profile updated securely (sensitive details encrypted with AES-256-GCM).",
        "user": format_user_public(updated, include_decrypted_pii=True),
    }


@router.post("/change-password")
async def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    current_user=Depends(get_current_user),
):
    if not verify_password(payload.current_password, current_user.get("password_hash", "")):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")

    db = get_db()
    await db.users.update_one(
        {"_id": current_user["_id"]},
        {"$set": {"password_hash": hash_password(payload.new_password), "updated_at": datetime.now(timezone.utc)}},
    )
    await db_manager.persist_if_embedded()
    await log_security_event(
        action="PASSWORD_CHANGED",
        status="success",
        severity="info",
        user_id=str(current_user["_id"]),
        user_email=current_user["email"],
        ip_address=get_client_ip(request),
    )
    return {"message": "Password updated successfully."}


@router.post("/forgot-password")
async def forgot_password(payload: ForgotPasswordRequest, request: Request):
    db = get_db()
    email = payload.email.strip().lower()
    user = await db.users.find_one({"email": email})

    response_data = {
        "message": "If an account exists for this email, a password reset token has been generated."
    }

    if user:
        raw_token = generate_reset_token()
        expires = datetime.now(timezone.utc) + timedelta(minutes=30)
        await db.users.update_one(
            {"_id": user["_id"]},
            {
                "$set": {
                    "reset_token_hash": hash_token(raw_token),
                    "reset_token_expires": expires,
                }
            },
        )
        await db_manager.persist_if_embedded()
        await log_security_event(
            action="PASSWORD_RESET_REQUESTED",
            status="success",
            severity="info",
            user_id=str(user["_id"]),
            user_email=email,
            ip_address=get_client_ip(request),
        )
        # In development mode, surface the one-time token so users can test reset end-to-end without SMTP
        if settings.APP_ENV != "production":
            response_data["dev_reset_token"] = raw_token

    return response_data


@router.post("/reset-password")
async def reset_password(payload: ResetPasswordRequest, request: Request):
    db = get_db()
    email = payload.email.strip().lower()
    user = await db.users.find_one({"email": email})
    if not user or not user.get("reset_token_hash"):
        raise HTTPException(status_code=400, detail="Invalid or expired reset token.")

    exp = user.get("reset_token_expires")
    if isinstance(exp, str):
        exp = datetime.fromisoformat(exp)
    if exp and exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)

    if (
        hash_token(payload.reset_token.strip()) != user.get("reset_token_hash")
        or not exp
        or exp < datetime.now(timezone.utc)
    ):
        await log_security_event(
            action="PASSWORD_RESET_FAILED",
            status="failure",
            severity="warning",
            user_email=email,
            ip_address=get_client_ip(request),
        )
        raise HTTPException(status_code=400, detail="Invalid or expired reset token.")

    await db.users.update_one(
        {"_id": user["_id"]},
        {
            "$set": {
                "password_hash": hash_password(payload.new_password),
                "updated_at": datetime.now(timezone.utc),
            },
            "$unset": {"reset_token_hash": "", "reset_token_expires": ""},
        },
    )
    await db_manager.persist_if_embedded()
    await log_security_event(
        action="PASSWORD_RESET_COMPLETED",
        status="success",
        severity="info",
        user_id=str(user["_id"]),
        user_email=email,
        ip_address=get_client_ip(request),
    )
    return {"message": "Password reset successfully. You can now log in with your new password."}


@router.post("/become-seller")
async def become_seller(
    payload: BecomeSellerRequest,
    request: Request,
    response: Response,
    current_user=Depends(get_current_user),
):
    if current_user["role"] == "admin":
        raise HTTPException(status_code=400, detail="Admin accounts already have full access.")

    db = get_db()
    updates = {
        "role": "seller",
        "business_name": sanitize_text(payload.business_name, 120),
        "city": sanitize_text(payload.city, 80),
        "is_verified_seller": True,
        "updated_at": datetime.now(timezone.utc),
    }
    if payload.phone:
        updates["phone_encrypted"] = encrypt_field_if_present(sanitize_text(payload.phone, 30))
    if payload.gov_id:
        updates["gov_id_encrypted"] = encrypt_field_if_present(sanitize_text(payload.gov_id, 60))

    await db.users.update_one({"_id": current_user["_id"]}, {"$set": updates})
    await db_manager.persist_if_embedded()

    updated = await db.users.find_one({"_id": current_user["_id"]})
    token_info = create_access_token(
        user_id=str(updated["_id"]), email=updated["email"], role="seller"
    )
    csrf = generate_csrf_token()
    _set_auth_cookies(response, token_info["access_token"], csrf)

    await log_security_event(
        action="ROLE_UPGRADED_TO_SELLER",
        status="success",
        severity="info",
        user_id=str(updated["_id"]),
        user_email=updated["email"],
        ip_address=get_client_ip(request),
        details={"business_name": updates["business_name"]},
    )
    return {
        "message": "Congratulations! Your RentMate Seller account is now active.",
        "access_token": token_info["access_token"],
        "user": format_user_public(updated, include_decrypted_pii=True),
    }
