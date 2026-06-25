from __future__ import annotations

from flask import Blueprint, request
from flask_login import current_user, login_user, logout_user

from ..extensions import db
from ..models import ChatMessage, Friendship, Notification, PostCategory, User
from ..security import create_access_token
from ..services.experience_service import grant_daily_login_exp
from .serializers import serialize_user
from .utils import api_error, api_login_required, api_response, json_payload


bp = Blueprint("api_auth", __name__)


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


@bp.post("/register")
def register():
    payload = json_payload()
    username = str(payload.get("username", "")).strip()
    nickname = str(payload.get("nickname", "")).strip()
    password = str(payload.get("password", ""))
    confirm_password = str(payload.get("confirmPassword", ""))

    errors: dict[str, str] = {}
    if len(username) < 3 or len(username) > 40:
        errors["username"] = "用户名长度需为 3-40 个字符。"
    if not username.replace("_", "").isalnum():
        errors["username"] = "用户名只能包含字母、数字和下划线。"
    if len(nickname) < 2 or len(nickname) > 40:
        errors["nickname"] = "昵称长度需为 2-40 个字符。"
    if len(password) < 6:
        errors["password"] = "密码至少 6 位。"
    if password != confirm_password:
        errors["confirmPassword"] = "两次输入的密码不一致。"
    if User.query.filter_by(username=username).first():
        errors["username"] = "这个用户名已经被使用。"
    if errors:
        return api_error("注册信息不完整。", 400, "VALIDATION_ERROR", errors)

    user = User(username=username, nickname=nickname)
    user.set_password(password)
    db.session.add(user)
    db.session.commit()
    return api_response({"user": serialize_user(user, include_private=True)}, "注册成功，请登录。", 201)


@bp.post("/logout")
def logout():
    logout_user()
    return api_response(None, "已退出登录。")
