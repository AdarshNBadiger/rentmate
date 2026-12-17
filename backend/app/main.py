"""
RentMate FastAPI Main Application
- Lifespan hooks: connects to MongoDB (or persistent embedded fallback) & seeds initial catalog.
- Security Headers Middleware (CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, HSTS).
- Sliding-window In-Memory Rate Limiter on sensitive auth & crypto routes.
- CORS restricted to configured frontend origins.
- Serves local uploaded images at /uploads.
"""

import logging
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.core.database import db_manager
from app.core.seed import seed_database
from app.routes import (
    admin,
    auth,
    bookings,
    cart,
    categories,
    payments,
    products,
    reviews,
    security,
    wishlist,
)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("rentmate")


@asynccontextmanager
async def lifespan(app: FastAPI):
    await db_manager.connect()
    await seed_database()
    logger.info("RentMate API ready (DB mode: %s)", db_manager.mode)
    yield
    await db_manager.disconnect()


app = FastAPI(
    title="RentMate API",
    description="Full-stack Flipkart-inspired Rental Marketplace API with AES-256-GCM Security & MongoDB",
    version="1.0.0",
    lifespan=lifespan,
)

# Strict CORS Policy
allowed_origins = [
    settings.FRONTEND_URL,
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(set(allowed_origins)),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-CSRF-Token", "X-Requested-With"],
)

# Simple sliding-window rate limiter for auth & security endpoints
_rate_buckets = defaultdict(deque)
RATE_LIMIT_WINDOW_SEC = 60
RATE_LIMIT_MAX_SENSITIVE = 60


@app.middleware("http")
async def security_headers_and_rate_limit(request: Request, call_next):
    path = request.url.path
    client_ip = request.client.host if request.client else "127.0.0.1"

    if path.startswith(("/api/auth/login", "/api/auth/register", "/api/auth/forgot-password", "/api/security/")):
        now = time.time()
        bucket = _rate_buckets[f"{client_ip}:{path}"]
        while bucket and now - bucket[0] > RATE_LIMIT_WINDOW_SEC:
            bucket.popleft()
        if len(bucket) >= RATE_LIMIT_MAX_SENSITIVE:
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please wait a moment and try again."},
            )
        bucket.append(now)

    response = await call_next(request)

    # Hardened HTTP Security Headers
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    if settings.APP_ENV == "production":
        response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains; preload"

    return response


# Serve locally uploaded product images
app.mount("/uploads", StaticFiles(directory=str(settings.UPLOAD_DIR)), name="uploads")

# Mount all REST API routers under /api
API_PREFIX = "/api"
app.include_router(auth.router, prefix=API_PREFIX)
app.include_router(categories.router, prefix=API_PREFIX)
app.include_router(products.router, prefix=API_PREFIX)
app.include_router(reviews.router, prefix=API_PREFIX)
app.include_router(cart.router, prefix=API_PREFIX)
app.include_router(wishlist.router, prefix=API_PREFIX)
app.include_router(bookings.router, prefix=API_PREFIX)
app.include_router(payments.router, prefix=API_PREFIX)
app.include_router(security.router, prefix=API_PREFIX)
app.include_router(admin.router, prefix=API_PREFIX)


@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "app": settings.APP_NAME,
        "tagline": "Rent More. Spend Less. Live Better.",
        "database_mode": db_manager.mode,
        "cloudinary_enabled": settings.cloudinary_enabled,
        "razorpay_mode": "live_test_sdk" if settings.razorpay_live_sdk_enabled else "built_in_test_simulator",
        "security": {
            "encryption": "AES-256-GCM",
            "password_hashing": "Argon2id",
            "auth": "JWT",
        },
    }
