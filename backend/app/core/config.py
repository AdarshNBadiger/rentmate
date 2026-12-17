import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    APP_NAME: str = os.getenv("APP_NAME", "RentMate")
    APP_ENV: str = os.getenv("APP_ENV", "development")
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8000"))
    FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:5173")

    # MongoDB
    MONGODB_URI: str = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
    MONGODB_DB_NAME: str = os.getenv("MONGODB_DB_NAME", "rentmate")
    ALLOW_EMBEDDED_DB_FALLBACK: bool = (
        os.getenv("ALLOW_EMBEDDED_DB_FALLBACK", "true").lower() == "true"
    )

    # JWT & Auth
    JWT_SECRET_KEY: str = os.getenv(
        "JWT_SECRET_KEY",
        "rm_fallback_dev_secret_change_immediately_in_production_2026",
    )
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    JWT_EXPIRE_MINUTES: int = int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))

    # AES-256-GCM Master Key (Backend only - NEVER exposed to frontend)
    AES_MASTER_KEY: str = os.getenv(
        "AES_MASTER_KEY",
        "7a9c3e5f1b8d4a206f8c1e9b3d5a7c24e6f0a8b2d4c6e8f1a3b5c7d9e0f2a4b6",
    )

    # Cloudinary (optional; local uploads fallback supported)
    CLOUDINARY_CLOUD_NAME: str = os.getenv("CLOUDINARY_CLOUD_NAME", "")
    CLOUDINARY_API_KEY: str = os.getenv("CLOUDINARY_API_KEY", "")
    CLOUDINARY_API_SECRET: str = os.getenv("CLOUDINARY_API_SECRET", "")

    # Razorpay Test Mode (optional; built-in test simulator if not set)
    RAZORPAY_KEY_ID: str = os.getenv("RAZORPAY_KEY_ID", "")
    RAZORPAY_KEY_SECRET: str = os.getenv("RAZORPAY_KEY_SECRET", "")

    # Local storage paths — use /tmp on Vercel serverless (read-only root fs)
    _IS_SERVERLESS = os.getenv("VERCEL") == "1" or bool(os.getenv("AWS_EXECUTION_ENV"))
    DATA_DIR: Path = Path("/tmp") if _IS_SERVERLESS else BASE_DIR / "data"
    UPLOAD_DIR: Path = Path("/tmp/uploads") if _IS_SERVERLESS else BASE_DIR / "uploads"

    @property
    def cloudinary_enabled(self) -> bool:
        return bool(
            self.CLOUDINARY_CLOUD_NAME
            and self.CLOUDINARY_API_KEY
            and self.CLOUDINARY_API_SECRET
        )

    @property
    def razorpay_live_sdk_enabled(self) -> bool:
        return bool(self.RAZORPAY_KEY_ID and self.RAZORPAY_KEY_SECRET)


settings = Settings()
try:
    settings.DATA_DIR.mkdir(parents=True, exist_ok=True)
    settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
except OSError:
    pass  # Directory may already exist or filesystem may be read-only; handled elsewhere
