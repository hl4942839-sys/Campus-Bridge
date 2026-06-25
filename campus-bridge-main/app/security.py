from urllib.parse import urlsplit, urlunsplit
from datetime import UTC, datetime, timedelta

import jwt

from flask import current_app, request

from .extensions import db
from .models import User


def safe_redirect_target(target: str | None) -> str | None:
    if not target:
        return None
    target = target.strip()
    parsed = urlsplit(target)
    if parsed.scheme or parsed.netloc:
        current_host = urlsplit(request.host_url).netloc
        if parsed.scheme not in {"http", "https"} or parsed.netloc != current_host:
            return None
        target = urlunsplit(("", "", parsed.path or "/", parsed.query, parsed.fragment))
    if not target.startswith("/") or target.startswith(("//", "\\")):
        return None
    return target


def safe_referrer(default_location: str) -> str:
    return safe_redirect_target(request.referrer) or default_location


def create_access_token(user: User, expires_delta: timedelta | None = None) -> str:
    now = datetime.now(UTC)
    expires = now + (expires_delta or timedelta(hours=current_app.config["JWT_ACCESS_TOKEN_HOURS"]))
    payload = {
        "sub": str(user.id),
        "username": user.username,
        "role": user.role,
        "iat": int(now.timestamp()),
        "exp": int(expires.timestamp()),
        "type": "access",
    }
    return jwt.encode(payload, current_app.config["JWT_SECRET_KEY"], algorithm="HS256")


def user_from_bearer_token(token: str | None) -> User | None:
    if not token:
        return None
    try:
        payload = jwt.decode(token, current_app.config["JWT_SECRET_KEY"], algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    if payload.get("type") != "access":
        return None
    try:
        user_id = int(payload.get("sub"))
    except (TypeError, ValueError):
        return None
    user = db.session.get(User, user_id)
    if not user or not user.is_active:
        return None
    return user
