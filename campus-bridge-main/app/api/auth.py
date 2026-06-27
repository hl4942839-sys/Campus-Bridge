from __future__ import annotations

from random import SystemRandom

from flask import Blueprint
from flask_login import current_user, login_user, logout_user
from sqlalchemy import func

from ..extensions import db
from ..models import ChatMessage, Friendship, Notification, PostCategory, User, football_badge_key_for
from ..security import create_access_token
from ..services.email_verification_service import (
    EmailDeliveryError,
    EmailVerificationError,
    create_and_send_code,
    is_valid_email,
    normalize_email,
    verify_code,
)
from ..services.experience_service import grant_daily_login_exp
from .serializers import serialize_user
from .utils import api_error, api_response, json_payload


bp = Blueprint("api_auth", __name__)
RNG = SystemRandom()


def _auto_nickname() -> str:
    for _ in range(20):
        nickname = f"校园同学{RNG.randrange(1000, 10000)}"
        if not User.query.filter_by(nickname=nickname).first():
            return nickname
    return f"校园同学{RNG.randrange(100000, 1000000)}"


def _email_owner(email: str) -> User | None:
    return User.query.filter(func.lower(User.email) == normalize_email(email)).first()


def _smtp_error_response(exc: EmailDeliveryError):
    db.session.rollback()
    return api_error(str(exc), 503, "EMAIL_SEND_FAILED")


def _unread_chat_count(user_id: int) -> int:
    return (
        ChatMessage.query.filter(
            ChatMessage.receiver_id == user_id,
            ChatMessage.is_read.is_(False),
            ChatMessage.deleted_by_receiver.is_(False),
        )
        .join(
            Friendship,
            (Friendship.user_id == ChatMessage.receiver_id)
            & (Friendship.friend_id == ChatMessage.sender_id)
            & (Friendship.is_deleted.is_(False)),
        )
        .count()
    )


def _bootstrap_payload(user: User) -> dict:
    return {
        "user": serialize_user(user, include_private=True),
        "accessToken": create_access_token(user),
        "navCounts": {
            "unreadNotifications": Notification.query.filter_by(user_id=user.id, is_read=False).count(),
            "unreadChats": _unread_chat_count(user.id),
        },
        "categories": [
            {"id": item.id, "name": item.name, "icon": item.icon, "color": item.color}
            for item in PostCategory.query.order_by(PostCategory.sort_order.asc()).all()
        ],
    }


@bp.get("/me")
def me():
    if not current_user.is_authenticated:
        return api_response(
            {
                "user": None,
                "accessToken": None,
                "navCounts": {"unreadNotifications": 0, "unreadChats": 0},
                "categories": [],
            },
            "未登录。",
        )
    return api_response(_bootstrap_payload(current_user))


@bp.post("/login")
def login():
    payload = json_payload()
    username = str(payload.get("username", "")).strip()
    password = str(payload.get("password", ""))
    remember = str(payload.get("remember", "")).lower() in {"1", "true", "yes", "on"}

    if not username or not password:
        return api_error("账号或密码不能为空。", 400, "VALIDATION_ERROR")

    user = User.query.filter_by(username=username).first()
    if not user or not user.check_password(password):
        return api_error("账号或密码错误。", 401, "INVALID_CREDENTIALS")
    if user.has_active_punishment("ban"):
        return api_error("该账号仍在封禁期内，暂时不能登录。", 403, "ACCOUNT_BANNED")
    if not login_user(user, remember=remember):
        return api_error("该账号当前不可登录。", 403, "ACCOUNT_DISABLED")

    if grant_daily_login_exp(user):
        message = "登录成功，今日活跃经验 +5。"
    else:
        message = "登录成功。"
    db.session.commit()
    return api_response(_bootstrap_payload(user), message)


@bp.post("/register/code")
def register_code():
    payload = json_payload()
    email = normalize_email(str(payload.get("email", "")))
    if not is_valid_email(email):
        return api_error("请输入有效邮箱。", 400, "VALIDATION_ERROR", {"email": "邮箱格式不正确。"})
    if _email_owner(email):
        return api_error("这个邮箱已经被注册。", 400, "VALIDATION_ERROR", {"email": "这个邮箱已经被注册。"})
    try:
        data = create_and_send_code(email, "register")
    except EmailVerificationError as exc:
        return api_error(str(exc), 400, "VALIDATION_ERROR")
    except EmailDeliveryError as exc:
        return _smtp_error_response(exc)
    return api_response(data, "验证码已发送，请查收邮箱。")


@bp.post("/register")
def register():
    payload = json_payload()
    username = str(payload.get("username", "")).strip()
    email = normalize_email(str(payload.get("email", "")))
    code = str(payload.get("code", "")).strip()
    password = str(payload.get("password", ""))
    confirm_password = str(payload.get("confirmPassword", ""))

    errors: dict[str, str] = {}
    if len(username) < 3 or len(username) > 40:
        errors["username"] = "用户名长度需为 3-40 个字符。"
    if not username.replace("_", "").isalnum():
        errors["username"] = "用户名只能包含字母、数字和下划线。"
    if not is_valid_email(email):
        errors["email"] = "邮箱格式不正确。"
    if not code:
        errors["code"] = "请输入邮箱验证码。"
    if len(password) < 6:
        errors["password"] = "密码至少 6 位。"
    if password != confirm_password:
        errors["confirmPassword"] = "两次输入的密码不一致。"
    if User.query.filter_by(username=username).first():
        errors["username"] = "这个用户名已经被使用。"
    if _email_owner(email):
        errors["email"] = "这个邮箱已经被注册。"
    if errors:
        return api_error("注册信息不完整。", 400, "VALIDATION_ERROR", errors)

    try:
        verify_code(email, "register", code)
    except EmailVerificationError as exc:
        return api_error(str(exc), 400, "INVALID_EMAIL_CODE", {"code": "验证码不正确或已过期。"})

    user = User(username=username, email=email, nickname=_auto_nickname())
    user.set_password(password)
    db.session.add(user)
    db.session.flush()
    user.football_badge_key = football_badge_key_for(user.id or username)
    db.session.commit()
    return api_response({"user": serialize_user(user, include_private=True)}, "注册成功，请登录。", 201)


@bp.post("/password-reset/code")
def password_reset_code():
    payload = json_payload()
    email = normalize_email(str(payload.get("email", "")))
    user = _email_owner(email)
    if not user:
        return api_error("没有找到使用该邮箱注册的账号。", 404, "EMAIL_NOT_FOUND")
    if email.endswith("@campus-bridge.local"):
        return api_error("该账号当前是虚拟邮箱，请联系管理员维护真实邮箱后再找回密码。", 400, "VIRTUAL_EMAIL")
    try:
        data = create_and_send_code(email, "reset_password", user)
    except EmailVerificationError as exc:
        return api_error(str(exc), 400, "VALIDATION_ERROR")
    except EmailDeliveryError as exc:
        return _smtp_error_response(exc)
    return api_response(data, "验证码已发送，请查收邮箱。")


@bp.post("/password-reset")
def password_reset():
    payload = json_payload()
    email = normalize_email(str(payload.get("email", "")))
    code = str(payload.get("code", "")).strip()
    new_password = str(payload.get("newPassword", ""))
    confirm_password = str(payload.get("confirmPassword", ""))
    user = _email_owner(email)
    if not user:
        return api_error("没有找到使用该邮箱注册的账号。", 404, "EMAIL_NOT_FOUND")
    if len(new_password) < 6 or new_password != confirm_password:
        return api_error("密码表单不完整。", 400, "VALIDATION_ERROR")
    try:
        verify_code(email, "reset_password", code, user)
    except EmailVerificationError as exc:
        return api_error(str(exc), 400, "INVALID_EMAIL_CODE", {"code": "验证码不正确或已过期。"})
    user.set_password(new_password)
    db.session.commit()
    return api_response(None, "密码已重置，请使用新密码登录。")


@bp.post("/logout")
def logout():
    logout_user()
    return api_response(None, "已退出登录。")
