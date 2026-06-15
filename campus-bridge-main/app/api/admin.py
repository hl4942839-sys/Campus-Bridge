from __future__ import annotations

from datetime import UTC, datetime

from flask import Blueprint, request
from flask_login import current_user
from sqlalchemy import or_

from ..extensions import db
from ..models import (
    AdminLog,
    CourseReview,
    CourseReviewReply,
    PersonalActivity,
    PersonalActivityComment,
    Post,
    PostComment,
    Punishment,
    Report,
    User,
    punishment_end_for,
)
from ..services.experience_service import add_experience
from ..services.notification_service import create_notification
from .serializers import serialize_report, serialize_user
from .utils import api_admin_required, api_error, api_response, json_payload, paginate_query


bp = Blueprint("api_admin", __name__)

PUNISHMENT_CHOICES = [
    ("warning", "警告"),
    ("no_comment", "禁止发表评论 3 天"),
    ("no_post", "禁止发帖 3 天"),
    ("no_course_review", "禁止课程评价 3 天"),
    ("ban_1", "封号 1 天"),
    ("ban_3", "封号 3 天"),
    ("ban_7", "封号 7 天"),
]
PUNISHMENT_TYPES = {key for key, _label in PUNISHMENT_CHOICES}


def _log(action: str, target_type: str, target_id: int, detail: str = "") -> None:
    db.session.add(AdminLog(admin=current_user, action=action, target_type=target_type, target_id=target_id, detail=detail))


def _target_summary(report: Report) -> str:
    if report.target_type == "post":
        post = db.session.get(Post, report.target_id)
        return post.title if post else "帖子已不存在"
    if report.target_type == "post_comment":
        comment = db.session.get(PostComment, report.target_id)
        return comment.content[:60] if comment else "评论已不存在"
    if report.target_type == "course_review":
        review = db.session.get(CourseReview, report.target_id)
        return review.content[:60] if review else "课程评价已不存在"
    if report.target_type == "course_review_reply":
        reply = db.session.get(CourseReviewReply, report.target_id)
        return reply.content[:60] if reply else "评价回复已不存在"
    if report.target_type == "activity":
        activity = db.session.get(PersonalActivity, report.target_id)
        return activity.content[:60] if activity else "动态已不存在"
    if report.target_type == "activity_comment":
        comment = db.session.get(PersonalActivityComment, report.target_id)
        return comment.content[:60] if comment else "动态评论已不存在"
    if report.target_type in {"user", "chat_user"}:
        user = db.session.get(User, report.target_id)
        return user.nickname if user else "用户已不存在"
    return "未知对象"


def _read_punishment_payload(payload: dict):
    punishment_type = str(payload.get("punishmentType") or payload.get("punishment_type") or "").strip()
    reason = str(payload.get("reason", "")).strip()
    if punishment_type not in PUNISHMENT_TYPES:
        return None, api_error("请选择有效的处罚类型。", 400, "VALIDATION_ERROR")
    if not (2 <= len(reason) <= 300):
        return None, api_error("处罚原因需为 2-300 字。", 400, "VALIDATION_ERROR")
    return (punishment_type, reason), None


def _delete_target_from_report(report: Report) -> bool:
    target = None
    desc = "违规内容被管理员删除"
    if report.target_type == "post":
        target = db.session.get(Post, report.target_id)
        desc = "帖子被管理员删除"
    elif report.target_type == "post_comment":
        target = db.session.get(PostComment, report.target_id)
        desc = "评论被管理员删除"
    elif report.target_type == "course_review":
        target = db.session.get(CourseReview, report.target_id)
        desc = "课程评价被管理员删除"
    elif report.target_type == "course_review_reply":
        target = db.session.get(CourseReviewReply, report.target_id)
        desc = "课程评价回复被管理员删除"
    elif report.target_type == "activity":
        target = db.session.get(PersonalActivity, report.target_id)
        desc = "个人动态被管理员删除"
    elif report.target_type == "activity_comment":
        target = db.session.get(PersonalActivityComment, report.target_id)
        desc = "动态评论被管理员删除"
    if not target:
        return False
    target.is_deleted = True
    author = getattr(target, "author", None)
    if author:
        add_experience(author, -20, "admin_deleted_content", desc)
    return True


def _serialize_report_with_summary(report: Report):
    data = serialize_report(report)
    data["targetSummary"] = _target_summary(report)
    return data


@bp.get("/dashboard")
@api_admin_required
def dashboard():
    now = datetime.now(UTC).replace(tzinfo=None)
    today = now.date()
    start = datetime(today.year, today.month, today.day)
    stats = {
        "pendingReports": Report.query.filter_by(status="pending").count(),
        "deactivationRequests": User.query.filter_by(deactivation_requested=True, account_active=True).count(),
        "todayPosts": Post.query.filter(Post.created_at >= start).count(),
        "todayComments": PostComment.query.filter(PostComment.created_at >= start).count(),
        "todayUsers": User.query.filter(User.created_at >= start).count(),
        "activePunishments": Punishment.query.filter(Punishment.is_active.is_(True), Punishment.ends_at >= now).count(),
    }
    recent_reports = Report.query.order_by(Report.created_at.desc()).limit(8).all()
    return api_response({"stats": stats, "recentReports": [_serialize_report_with_summary(report) for report in recent_reports]})


@bp.get("/reports")
@api_admin_required
def reports():
    status = request.args.get("status", "pending")
    query = Report.query
    if status != "all":
        query = query.filter_by(status=status)
    rows, pagination = paginate_query(query.order_by(Report.created_at.desc()))
    return api_response(
        {
            "reports": [_serialize_report_with_summary(report) for report in rows],
            "status": status,
            "punishmentChoices": PUNISHMENT_CHOICES,
            "pagination": pagination,
        }
    )


@bp.post("/reports/<int:report_id>/<action>")
@api_admin_required
def handle_report(report_id: int, action: str):
    report = Report.query.get(report_id)
    if not report:
        return api_error("举报不存在。", 404, "NOT_FOUND")
    payload = json_payload()
    admin_note = str(payload.get("adminNote") or payload.get("admin_note") or "").strip()
    if len(admin_note) > 300:
        return api_error("处理说明过长。", 400, "VALIDATION_ERROR")
    if action == "reject":
        report.status = "rejected"
        report.admin_note = admin_note or "管理员已驳回举报。"
        message = "举报已驳回。"
    elif action == "resolve":
        report.status = "resolved"
        report.admin_note = admin_note or "管理员已处理举报。"
        message = "举报已标记处理。"
    elif action == "delete":
        if not _delete_target_from_report(report):
            return api_error("未找到可删除的内容。", 404, "NOT_FOUND")
        report.status = "content_deleted"
        report.admin_note = admin_note or "违规内容已删除。"
        message = "违规内容已删除。"
    else:
        return api_error("未知操作。", 400, "UNKNOWN_ACTION")

    report.admin = current_user
    report.handled_at = datetime.now(UTC).replace(tzinfo=None)
    _log(f"report_{action}", "report", report.id, report.admin_note)
    if report.reporter:
        create_notification(report.reporter, "report_result", "举报处理结果", report.admin_note, "report", report.id)
    if report.reported_user:
        create_notification(report.reported_user, "admin_notice", "你的内容被管理员处理", report.admin_note, "report", report.id)
    db.session.commit()
    return api_response(_serialize_report_with_summary(report), message)


@bp.post("/reports/<int:report_id>/punish")
@api_admin_required
def punish_from_report(report_id: int):
    report = Report.query.get(report_id)
    if not report:
        return api_error("举报不存在。", 404, "NOT_FOUND")
    if not report.reported_user:
        return api_error("该举报没有可处罚的用户。", 400, "VALIDATION_ERROR")
    if report.reported_user_id == current_user.id:
        return api_error("不能处罚当前登录的管理员账号。", 400, "SELF_PUNISH_FORBIDDEN")
    payload, error = _read_punishment_payload(json_payload())
    if error:
        return error
    punishment_type, reason = payload
    punishment = Punishment(user=report.reported_user, admin=current_user, report=report, type=punishment_type, reason=reason, ends_at=punishment_end_for(punishment_type))
    db.session.add(punishment)
    report.status = "punished"
    report.admin = current_user
    report.admin_note = reason
    report.handled_at = datetime.now(UTC).replace(tzinfo=None)
    add_experience(report.reported_user, -50, "punished", reason)
    create_notification(report.reported_user, "punishment", "你收到了管理员处罚", reason, "report", report.id)
    _log("punish_user", "user", report.reported_user_id, reason)
    db.session.commit()
    return api_response(_serialize_report_with_summary(report), "处罚已生效。")


@bp.get("/users")
@api_admin_required
def users():
    q = request.args.get("q", "").strip()
    query = User.query
    if q:
        like = f"%{q}%"
        query = query.filter(or_(User.username.ilike(like), User.nickname.ilike(like)))
    users_list, pagination = paginate_query(query.order_by(User.created_at.desc()))
    deactivation_requests = User.query.filter_by(deactivation_requested=True, account_active=True).order_by(User.deactivation_requested_at.asc()).all()
    return api_response(
        {
            "users": [serialize_user(user, include_private=True) | {"hasActivePunishment": user.has_active_punishment()} for user in users_list],
            "q": q,
            "deactivationRequests": [serialize_user(user, include_private=True) for user in deactivation_requests],
            "punishmentChoices": PUNISHMENT_CHOICES,
            "pagination": pagination,
        }
    )


@bp.post("/users/<int:user_id>/punish")
@api_admin_required
def punish_user(user_id: int):
    user = User.query.get(user_id)
    if not user:
        return api_error("用户不存在。", 404, "NOT_FOUND")
    if user.id == current_user.id:
        return api_error("不能处罚当前登录的管理员账号。", 400, "SELF_PUNISH_FORBIDDEN")
    payload, error = _read_punishment_payload(json_payload())
    if error:
        return error
    punishment_type, reason = payload
    punishment = Punishment(user=user, admin=current_user, type=punishment_type, reason=reason, ends_at=punishment_end_for(punishment_type))
    db.session.add(punishment)
    add_experience(user, -50, "punished", reason)
    create_notification(user, "punishment", "你收到了管理员处罚", reason, "user", user.id)
    _log("punish_user", "user", user.id, reason)
    db.session.commit()
    return api_response(None, "处罚已生效。")


@bp.post("/users/<int:user_id>/deactivation/<action>")
@api_admin_required
def handle_deactivation(user_id: int, action: str):
    user = User.query.get(user_id)
    if not user:
        return api_error("用户不存在。", 404, "NOT_FOUND")
    if user.is_admin:
        return api_error("管理员账号不能注销。", 400, "ADMIN_DEACTIVATION_FORBIDDEN")
    if not user.deactivation_requested:
        return api_error("该用户没有待审核的注销申请。", 400, "VALIDATION_ERROR")
    if action == "approve":
        user.account_active = False
        user.deactivation_requested = False
        user.deactivation_reason = ""
        user.deactivation_requested_at = None
        create_notification(user, "deactivation_approved", "注销申请已通过", "账号已停用，公开内容保留归档。", "user", user.id)
        _log("approve_deactivation", "user", user.id, "注销申请已通过")
        message = "注销申请已通过，账号已停用。"
    elif action == "reject":
        user.deactivation_requested = False
        user.deactivation_reason = ""
        user.deactivation_requested_at = None
        create_notification(user, "deactivation_rejected", "注销申请未通过", "管理员已驳回本次注销申请。", "user", user.id)
        _log("reject_deactivation", "user", user.id, "注销申请已驳回")
        message = "注销申请已驳回。"
    else:
        return api_error("未知操作。", 400, "UNKNOWN_ACTION")
    db.session.commit()
    return api_response(serialize_user(user, include_private=True), message)


@bp.post("/punishments/<int:punishment_id>/release")
@api_admin_required
def release_punishment(punishment_id: int):
    punishment = Punishment.query.get(punishment_id)
    if not punishment:
        return api_error("处罚记录不存在。", 404, "NOT_FOUND")
    punishment.is_active = False
    create_notification(punishment.user, "punishment_release", "处罚已解除", punishment.reason, "user", punishment.user_id)
    _log("release_punishment", "punishment", punishment.id, punishment.reason)
    db.session.commit()
    return api_response(None, "处罚已解除。")


@bp.get("/posts")
@api_admin_required
def posts():
    q = request.args.get("q", "").strip()
    query = Post.query
    if q:
        like = f"%{q}%"
        query = query.filter(or_(Post.title.ilike(like), Post.content.ilike(like)))
    rows, pagination = paginate_query(query.order_by(Post.created_at.desc()))
    return api_response(
        {
            "posts": [
                {
                    "id": post.id,
                    "title": post.title,
                    "content": post.content,
                    "author": serialize_user(post.author),
                    "category": {"id": post.category.id, "name": post.category.name},
                    "createdAt": post.created_at.isoformat(),
                    "isDeleted": post.is_deleted,
                }
                for post in rows
            ],
            "q": q,
            "pagination": pagination,
        }
    )


@bp.delete("/posts/<int:post_id>")
@api_admin_required
def delete_post(post_id: int):
    post = Post.query.get(post_id)
    if not post:
        return api_error("帖子不存在。", 404, "NOT_FOUND")
    post.is_deleted = True
    add_experience(post.author, -20, "admin_deleted_content", "帖子被管理员删除")
    _log("delete_post", "post", post.id, post.title)
    db.session.commit()
    return api_response(None, "帖子已删除。")


@bp.get("/comments")
@api_admin_required
def comments():
    q = request.args.get("q", "").strip()
    query = PostComment.query
    if q:
        query = query.filter(PostComment.content.ilike(f"%{q}%"))
    rows, pagination = paginate_query(query.order_by(PostComment.created_at.desc()))
    return api_response(
        {
            "comments": [
                {
                    "id": comment.id,
                    "content": comment.content,
                    "author": serialize_user(comment.author),
                    "postId": comment.post_id,
                    "postTitle": comment.post.title if comment.post else "",
                    "createdAt": comment.created_at.isoformat(),
                    "isDeleted": comment.is_deleted,
                }
                for comment in rows
            ],
            "q": q,
            "pagination": pagination,
        }
    )


@bp.delete("/comments/<int:comment_id>")
@api_admin_required
def delete_comment(comment_id: int):
    comment = PostComment.query.get(comment_id)
    if not comment:
        return api_error("评论不存在。", 404, "NOT_FOUND")
    comment.is_deleted = True
    add_experience(comment.author, -20, "admin_deleted_content", "评论被管理员删除")
    _log("delete_comment", "post_comment", comment.id, comment.content[:80])
    db.session.commit()
    return api_response(None, "评论已删除。")


@bp.get("/punishments")
@api_admin_required
def punishments():
    rows, pagination = paginate_query(Punishment.query.order_by(Punishment.created_at.desc()))
    return api_response(
        {
            "punishments": [
                {
                    "id": row.id,
                    "user": serialize_user(row.user),
                    "admin": serialize_user(row.admin),
                    "reportId": row.report_id,
                    "type": row.type,
                    "reason": row.reason,
                    "startsAt": row.starts_at.isoformat(),
                    "endsAt": row.ends_at.isoformat(),
                    "createdAt": row.created_at.isoformat(),
                    "isActive": row.is_active,
                    "isCurrent": row.is_current,
                }
                for row in rows
            ],
            "pagination": pagination,
        }
    )
