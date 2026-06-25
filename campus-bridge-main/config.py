from pathlib import Path
import os


BASE_DIR = Path(__file__).resolve().parent


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "campus-bridge-dev-secret-change-me")
    JWT_SECRET_KEY = os.environ.get("JWT_SECRET_KEY", SECRET_KEY)
    JWT_ACCESS_TOKEN_HOURS = int(os.environ.get("JWT_ACCESS_TOKEN_HOURS", "8"))
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        "DATABASE_URL", f"sqlite:///{BASE_DIR / 'campus_bridge.sqlite3'}"
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    MAX_CONTENT_LENGTH = 16 * 1024 * 1024
    MAX_FORM_MEMORY_SIZE = 16 * 1024 * 1024
    MAX_FORM_PARTS = 64
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    REMEMBER_COOKIE_HTTPONLY = True
    REMEMBER_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = os.environ.get("SESSION_COOKIE_SECURE", "0").lower() in {"1", "true", "yes"}
    REMEMBER_COOKIE_SECURE = SESSION_COOKIE_SECURE
    CORS_ORIGINS = {
        origin.strip()
        for origin in os.environ.get("CORS_ORIGINS", "http://localhost:4200,http://127.0.0.1:4200").split(",")
        if origin.strip()
    }
    UPLOAD_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}
    POST_IMAGE_LIMIT = 3
    AVATAR_MAX_SIZE = 2 * 1024 * 1024
    POST_IMAGE_MAX_SIZE = 5 * 1024 * 1024
    CHAT_IMAGE_MAX_SIZE = 5 * 1024 * 1024
    COURSE_IMAGE_MAX_SIZE = 5 * 1024 * 1024
