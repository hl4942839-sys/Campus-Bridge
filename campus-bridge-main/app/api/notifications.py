from __future__ import annotations

from flask import Blueprint
from flask_login import current_user

from ..extensions import db
from ..models import Notification
from .serializers import serialize_notification
from .utils import api_error, api_login_required, api_response, json_payload


bp = Blueprint("api_notifications", __name__)


@bp.get("")
@api_login_required
def index():
    notices = Notification.query.filter_by(user_id=current_user.id).order_by(Notification.created_at.desc()).all()
    return api_response([serialize_notification(notice) for notice in notices])


@bp.get("/preferences")
@api_login_required
def preferences():
    muted = [item.strip() for item in (current_user.notification_muted_types or "").split(",") if item.strip()]
    return api_response({"mutedTypes": muted})


@bp.post("/preferences")
@api_login_required
def update_preferences():
    allowed = {"friend", "comment", "reply", "like", "course_reply", "course_like", "admin_notice", "punishment", "report_result"}
    raw_values = json_payload().get("mutedTypes", [])
    if not isinstance(raw_values, list):
        return api_error("通知偏好格式不正确。", 400, "VALIDATION_ERROR")
    muted = []
    for item in raw_values:
        value = str(item).strip()
        if value in allowed and value not in muted:
            muted.append(value)
    current_user.notification_muted_types = ",".join(muted)
    db.session.commit()
    return api_response({"mutedTypes": muted}, "通知偏好已保存。")


@bp.post("/read-all")
@api_login_required
def read_all():
    Notification.query.filter_by(user_id=current_user.id, is_read=False).update({"is_read": True})
    db.session.commit()
    return api_response(None, "所有通知已标记为已读。")


@bp.post("/<int:notice_id>/open")
@api_login_required
def open_notice(notice_id: int):
    notice = Notification.query.filter_by(id=notice_id, user_id=current_user.id).first()
    if not notice:
        return api_error("通知不存在。", 404, "NOT_FOUND")
    notice.is_read = True
    db.session.commit()
    target_url = "/notifications"
    if notice.target_type == "post":
        target_url = f"/forum/posts/{notice.target_id}"
    elif notice.target_type == "course":
        target_url = f"/courses/{notice.target_id}"
    elif notice.target_type == "user":
        target_url = f"/profiles/{notice.target_id}"
    elif notice.target_type == "friend_request":
        target_url = "/chat/requests"
    return api_response({"targetUrl": target_url, "notice": serialize_notification(notice)})


@bp.post("/<int:notice_id>/toggle-read")
@api_login_required
def toggle_read(notice_id: int):
    notice = Notification.query.filter_by(id=notice_id, user_id=current_user.id).first()
    if not notice:
        return api_error("通知不存在。", 404, "NOT_FOUND")
    notice.is_read = not notice.is_read
    db.session.commit()
    return api_response(serialize_notification(notice), "通知状态已更新。")


@bp.delete("/<int:notice_id>")
@api_login_required
def delete_notice(notice_id: int):
    notice = Notification.query.filter_by(id=notice_id, user_id=current_user.id).first()
    if not notice:
        return api_error("通知不存在。", 404, "NOT_FOUND")
    db.session.delete(notice)
    db.session.commit()
    return api_response(None, "通知已删除。")
