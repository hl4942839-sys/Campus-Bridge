from pathlib import Path
import os


BASE_DIR = Path(__file__).resolve().parent


def _load_dotenv() -> None:
    env_path = BASE_DIR / ".env"
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


_load_dotenv()


class Config:
    SECRET_KEY = os.environ.get("SECRET_KEY", "campus-bridge-dev-secret-change-me")
    JWT_SECRET_KEY = os.environ.get("JWT_SECRET_KEY", SECRET_KEY)
    JWT_ACCESS_TOKEN_HOURS = int(os.environ.get("JWT_ACCESS_TOKEN_HOURS", "8"))
    SQLALCHEMY_DATABASE_URI = os.environ.get(
        "DATABASE_URL", f"sqlite:///{BASE_DIR / 'campus_bridge.sqlite3'}"
    )
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    MAX_CONTENT_LENGTH = 24 * 1024 * 1024
    MAX_FORM_MEMORY_SIZE = 24 * 1024 * 1024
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
    CHAT_ATTACHMENT_EXTENSIONS = UPLOAD_EXTENSIONS | {".doc", ".docx", ".xls", ".xlsx", ".csv", ".pdf", ".md", ".markdown"}
    POST_IMAGE_LIMIT = 3
    AVATAR_MAX_SIZE = 2 * 1024 * 1024
    POST_IMAGE_MAX_SIZE = 5 * 1024 * 1024
    CHAT_IMAGE_MAX_SIZE = 5 * 1024 * 1024
    CHAT_ATTACHMENT_MAX_SIZE = 20 * 1024 * 1024
    COURSE_IMAGE_MAX_SIZE = 5 * 1024 * 1024
    ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL", "3314926317@qq.com")
    MAIL_SERVER = os.environ.get("MAIL_SERVER", "smtp.qq.com")
    MAIL_PORT = int(os.environ.get("MAIL_PORT", "465"))
    MAIL_USERNAME = os.environ.get("MAIL_USERNAME", ADMIN_EMAIL)
    MAIL_PASSWORD = os.environ.get("MAIL_PASSWORD", "")
    MAIL_DEFAULT_SENDER = os.environ.get("MAIL_DEFAULT_SENDER", MAIL_USERNAME)
    MAIL_USE_SSL = os.environ.get("MAIL_USE_SSL", "1").lower() in {"1", "true", "yes", "on"}
    MAIL_USE_TLS = os.environ.get("MAIL_USE_TLS", "0").lower() in {"1", "true", "yes", "on"}
    MAIL_TIMEOUT_SECONDS = int(os.environ.get("MAIL_TIMEOUT_SECONDS", "12"))
    EMAIL_CODE_EXPIRES_MINUTES = int(os.environ.get("EMAIL_CODE_EXPIRES_MINUTES", "10"))
    EMAIL_CODE_TEST_ECHO = os.environ.get("EMAIL_CODE_TEST_ECHO", "0").lower() in {"1", "true", "yes", "on"}
