from __future__ import annotations

from flask import Blueprint, current_app, request
from flask_login import current_user
from sqlalchemy import and_, or_

from ..extensions import db
from ..models import ChatMessage, FriendRequest, Friendship, Report, User, utcnow
from ..services.notification_service import create_notification
from ..services.upload_service import UploadError, save_chat_attachment
from .forum import REPORT_REASON_LABELS, report_reason_label
from .serializers import serialize_message, serialize_user
from .utils import api_error, api_login_required, api_response, ensure_clean_content, json_payload


bp = Blueprint("api_chat", __name__)


def are_friends(user_id: int, friend_id: int) -> bool:
    return Friendship.query.filter_by(user_id=user_id, friend_id=friend_id, is_deleted=False).first() is not None


def unread_chat_count(user_id: int, friend_id: int | None = None) -> int:
    query = ChatMessage.query.filter(
        ChatMessage.receiver_id == user_id,
        ChatMessage.is_read.is_(False),
        ChatMessage.deleted_by_receiver.is_(False),
    )
    if friend_id is not None:
        query = query.filter(ChatMessage.sender_id == friend_id)
    return query.join(
        Friendship,
        and_(Friendship.user_id == ChatMessage.receiver_id, Friendship.friend_id == ChatMessage.sender_id, Friendship.is_deleted.is_(False)),
    ).count()


def _friends_for(user_id: int):
    rows = Friendship.query.filter_by(user_id=user_id, is_deleted=False).all()
    friends = []
    for row in rows:
        latest = (
            ChatMessage.query.filter(
                or_(
                    and_(ChatMessage.sender_id == user_id, ChatMessage.receiver_id == row.friend_id, ChatMessage.deleted_by_sender.is_(False)),
                    and_(ChatMessage.sender_id == row.friend_id, ChatMessage.receiver_id == user_id, ChatMessage.deleted_by_receiver.is_(False)),
                )
            )
            .order_by(ChatMessage.created_at.desc())
            .first()
        )
        friends.append({"user": serialize_user(row.friend), "latest": serialize_message(latest) if latest else None, "unread": unread_chat_count(user_id, row.friend_id)})
    friends.sort(key=lambda item: item["latest"]["createdAt"] if item["latest"] else item["user"]["createdAt"], reverse=True)
    return friends


@bp.get("/friends")
@api_login_required
def friends():
    return api_response({"friends": _friends_for(current_user.id)})


@bp.get("/conversations/<int:friend_id>")
@api_login_required
def conversation(friend_id: int):
    friend = User.query.get(friend_id)
    if not friend:
        return api_error("用户不存在。", 404, "NOT_FOUND")
    if not are_friends(current_user.id, friend.id):
        return api_error("只有好友之间才能聊天。", 403, "NOT_FRIENDS")
    ChatMessage.query.filter_by(sender_id=friend.id, receiver_id=current_user.id, is_read=False).update({"is_read": True})
    db.session.commit()
    messages = (
        ChatMessage.query.filter(
            or_(
                and_(ChatMessage.sender_id == current_user.id, ChatMessage.receiver_id == friend.id, ChatMessage.deleted_by_sender.is_(False)),
                and_(ChatMessage.sender_id == friend.id, ChatMessage.receiver_id == current_user.id, ChatMessage.deleted_by_receiver.is_(False)),
            )
        )
        .order_by(ChatMessage.created_at.asc())
        .all()
    )
    return api_response({"friend": serialize_user(friend), "friends": _friends_for(current_user.id), "messages": [serialize_message(message) for message in messages]})


@bp.post("/conversations/<int:friend_id>/messages")
@api_login_required
def send_message(friend_id: int):
    friend = User.query.get(friend_id)
    if not friend:
        return api_error("用户不存在。", 404, "NOT_FOUND")
    if not are_friends(current_user.id, friend.id):
        return api_error("只有好友之间才能聊天。", 403, "NOT_FRIENDS")
    content = request.form.get("content", "").strip()
    moderation_error = ensure_clean_content({"content": content})
    if moderation_error:
        return moderation_error
    attachment_path = None
    attachment_name = ""
    attachment_mime = ""
    file = request.files.get("attachment") or request.files.get("image")
    if file and file.filename:
        try:
            attachment_path = save_chat_attachment(file, "chat", current_app.config["CHAT_ATTACHMENT_MAX_SIZE"])
            attachment_name = file.filename[:255]
            attachment_mime = (file.mimetype or "")[:120]
        except UploadError as exc:
            return api_error(str(exc), 400, "UPLOAD_ERROR")
    if not content and not attachment_path:
        return api_error("消息内容和附件不能同时为空。", 400, "VALIDATION_ERROR")
    message = ChatMessage(
        sender=current_user,
        receiver=friend,
        content=content,
        image_path=attachment_path,
        attachment_name=attachment_name,
        attachment_mime=attachment_mime,
        message_type="attachment" if attachment_path and not content else "mixed" if attachment_path else "text",
    )
    db.session.add(message)
    db.session.commit()
    return api_response(serialize_message(message), "消息已发送。", 201)


@bp.post("/friends/<int:user_id>/requests")
@api_login_required
def add_friend(user_id: int):
    receiver = User.query.get(user_id)
    if not receiver:
        return api_error("用户不存在。", 404, "NOT_FOUND")
    if receiver.id == current_user.id:
        return api_error("不能添加自己为好友。", 400, "SELF_REQUEST")
    if are_friends(current_user.id, receiver.id):
        return api_error("你们已经是好友。", 400, "ALREADY_FRIENDS")
    existing = FriendRequest.query.filter_by(sender_id=current_user.id, receiver_id=receiver.id, status="pending").first()
    if existing:
        return api_response({"requestId": existing.id}, "好友申请已发送，请等待对方处理。")
    payload = json_payload()
    message = str(payload.get("message", "你好，想加你为好友。")).strip()
    if len(message) > 160:
        return api_error("申请说明过长。", 400, "VALIDATION_ERROR")
    moderation_error = ensure_clean_content({"message": message})
    if moderation_error:
        return moderation_error
    request_obj = FriendRequest(sender=current_user, receiver=receiver, message=message)
    db.session.add(request_obj)
    create_notification(receiver, "friend_request", "你收到一条好友申请", current_user.nickname, "friend_request", request_obj.id)
    db.session.commit()
    return api_response({"requestId": request_obj.id}, "好友申请已发送。", 201)


@bp.get("/requests")
@api_login_required
def requests():
    incoming = FriendRequest.query.filter_by(receiver_id=current_user.id, status="pending").order_by(FriendRequest.created_at.desc()).all()
    outgoing = FriendRequest.query.filter_by(sender_id=current_user.id).order_by(FriendRequest.created_at.desc()).limit(20).all()
    return api_response(
        {
            "incoming": [
                {
                    "id": row.id,
                    "sender": serialize_user(row.sender),
                    "receiver": serialize_user(row.receiver),
                    "message": row.message,
                    "status": row.status,
                    "createdAt": row.created_at.isoformat(),
                    "handledAt": row.handled_at.isoformat() if row.handled_at else None,
                }
                for row in incoming
            ],
            "outgoing": [
                {
                    "id": row.id,
                    "sender": serialize_user(row.sender),
                    "receiver": serialize_user(row.receiver),
                    "message": row.message,
                    "status": row.status,
                    "createdAt": row.created_at.isoformat(),
                    "handledAt": row.handled_at.isoformat() if row.handled_at else None,
                }
                for row in outgoing
            ],
        }
    )


@bp.post("/requests/<int:request_id>/<action>")
@api_login_required
def handle_request(request_id: int, action: str):
    request_obj = FriendRequest.query.filter_by(id=request_id, receiver_id=current_user.id, status="pending").first()
    if not request_obj:
        return api_error("好友申请不存在。", 404, "NOT_FOUND")
    if action not in {"accept", "reject"}:
        return api_error("未知操作。", 400, "UNKNOWN_ACTION")
    request_obj.status = "accepted" if action == "accept" else "rejected"
    request_obj.handled_at = utcnow()
    if action == "accept":
        for user_id, friend_id in [(request_obj.sender_id, request_obj.receiver_id), (request_obj.receiver_id, request_obj.sender_id)]:
            existing = Friendship.query.filter_by(user_id=user_id, friend_id=friend_id).first()
            if existing:
                existing.is_deleted = False
            else:
                db.session.add(Friendship(user_id=user_id, friend_id=friend_id))
        create_notification(request_obj.sender, "friend_accept", "好友申请已通过", current_user.nickname, "user", current_user.id)
        message = "已同意好友申请。"
    else:
        create_notification(request_obj.sender, "friend_reject", "好友申请被拒绝", current_user.nickname, "user", current_user.id)
        message = "已拒绝好友申请。"
    db.session.commit()
    return api_response(None, message)


@bp.delete("/friends/<int:friend_id>")
@api_login_required
def delete_friend(friend_id: int):
    if not are_friends(current_user.id, friend_id):
        return api_error("你们当前不是好友。", 400, "NOT_FRIENDS")
    Friendship.query.filter(
        or_(
            and_(Friendship.user_id == current_user.id, Friendship.friend_id == friend_id),
            and_(Friendship.user_id == friend_id, Friendship.friend_id == current_user.id),
        )
    ).update({"is_deleted": True}, synchronize_session=False)
    db.session.commit()
    return api_response(None, "已删除好友，双方不能继续聊天。")


@bp.delete("/conversations/<int:friend_id>/messages")
@api_login_required
def clear_history(friend_id: int):
    if not are_friends(current_user.id, friend_id):
        return api_error("你们当前不是好友。", 400, "NOT_FRIENDS")
    ChatMessage.query.filter_by(sender_id=current_user.id, receiver_id=friend_id).update({"deleted_by_sender": True})
    ChatMessage.query.filter_by(sender_id=friend_id, receiver_id=current_user.id).update({"deleted_by_receiver": True})
    db.session.commit()
    return api_response(None, "已删除你这边的聊天记录。")


@bp.post("/friends/<int:friend_id>/report")
@api_login_required
def report_chat_user(friend_id: int):
    friend = User.query.get(friend_id)
    if not friend:
        return api_error("用户不存在。", 404, "NOT_FOUND")
    if friend.id == current_user.id:
        return api_error("不能举报自己。", 400, "SELF_REPORT")
    if not are_friends(current_user.id, friend.id):
        return api_error("只有好友之间才能从聊天页举报。", 403, "NOT_FRIENDS")
    payload = json_payload()
    reason = str(payload.get("reason", "")).strip()
    description = str(payload.get("description", "")).strip()
    if reason not in REPORT_REASON_LABELS:
        return api_error("请选择举报类型。", 400, "VALIDATION_ERROR")
    db.session.add(
        Report(
            reporter=current_user,
            reported_user=friend,
            target_type="chat_user",
            target_id=friend.id,
            reason=report_reason_label(reason),
            description=description[:300],
        )
    )
    db.session.commit()
    return api_response(None, "举报已提交。", 201)
