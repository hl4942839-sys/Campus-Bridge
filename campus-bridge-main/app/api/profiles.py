from __future__ import annotations

from flask import Blueprint, current_app, request
from flask_login import current_user

from ..extensions import db
from ..models import (
    CourseReview,
    FriendRequest,
    Friendship,
    PersonalActivity,
    PersonalActivityComment,
    PersonalActivityImage,
    PersonalActivityLike,
    Post,
    PostFavorite,
    Report,
    User,
    utcnow,
)
from ..services.email_verification_service import EmailDeliveryError, EmailVerificationError, create_and_send_code, verify_code
from ..services.experience_service import add_experience, get_user_level
from ..services.notification_service import create_notification
from ..services.permission_service import can_comment, can_post
from ..services.upload_service import UploadError, save_multiple, save_upload
from .forum import REPORT_REASON_LABELS, report_reason_label
from .serializers import serialize_activity, serialize_activity_comment, serialize_course_review, serialize_post, serialize_user
from .utils import api_error, api_login_required, api_response, ensure_clean_content, ensure_permission, int_or_none, json_payload


bp = Blueprint("api_profiles", __name__)

ACTIVITY_IMAGE_LIMIT = 3
ACTIVITY_IMAGE_MAX_SIZE = 5 * 1024 * 1024
COVER_IMAGE_MAX_SIZE = 5 * 1024 * 1024
PROFILE_DEPARTMENTS = {
    "计算机学院",
    "软件学院",
    "人工智能学院",
    "电子信息学院",
    "数学与统计学院",
    "经济管理学院",
    "外国语学院",
    "机械工程学院",
    "材料科学与工程学院",
    "艺术设计学院",
    "马克思主义学院",
    "体育学院",
    "心理健康教育中心",
    "创新创业学院",
}
PROFILE_GRADES = {"2022级", "2023级", "2024级", "2025级", "2026级"}


def _friend_state(viewer_id: int, target_id: int) -> str:
    if viewer_id == target_id:
        return "self"
    friendship = Friendship.query.filter_by(user_id=viewer_id, friend_id=target_id, is_deleted=False).first()
    if friendship:
        return "friends"
    pending_sent = FriendRequest.query.filter_by(sender_id=viewer_id, receiver_id=target_id, status="pending").first()
    if pending_sent:
        return "pending_sent"
    pending_received = FriendRequest.query.filter_by(sender_id=target_id, receiver_id=viewer_id, status="pending").first()
    if pending_received:
        return "pending_received"
    return "none"


def _can_view_activity(activity: PersonalActivity, viewer: User) -> bool:
    if activity.is_deleted:
        return False
    if activity.author_id == viewer.id or viewer.is_admin:
        return True
    if activity.visibility == "public":
        return True
    if activity.visibility == "friends":
        return _friend_state(viewer.id, activity.author_id) == "friends"
    return False


def _visible_activities(user: User, viewer: User) -> list[PersonalActivity]:
    activities = (
        PersonalActivity.query.filter_by(author_id=user.id, is_deleted=False)
        .order_by(PersonalActivity.created_at.desc())
        .limit(30)
        .all()
    )
    return [activity for activity in activities if _can_view_activity(activity, viewer)]


def _can_view_favorites(user: User, viewer: User) -> bool:
    if user.id == viewer.id or viewer.is_admin:
        return True
    return user.favorites_visibility != "private"


def _serialize_favorite(row: PostFavorite) -> dict:
    post = row.post
    return {
        "id": row.id,
        "createdAt": row.created_at.isoformat() if row.created_at else None,
        "targetType": "post",
        "targetId": post.id,
        "title": post.title,
        "summary": post.content[:120],
        "url": f"/forum/posts/{post.id}",
        "category": post.category.name,
        "author": serialize_user(post.author),
        "likeCount": post.like_count,
        "commentCount": post.comment_count,
    }


def _visibility_label(value: str) -> str:
    return {"public": "所有人可见", "friends": "仅好友可见", "private": "仅自己可见"}.get(value, "所有人可见")


@bp.get("/me")
@api_login_required
def me():
    return api_response(serialize_user(current_user, include_private=True))


@bp.get("/<int:user_id>")
@api_login_required
def detail(user_id: int):
    user = User.query.get(user_id)
    if not user:
        return api_error("用户不存在。", 404, "NOT_FOUND")
    posts = Post.query.filter_by(author_id=user.id, is_deleted=False).order_by(Post.created_at.desc()).limit(30).all()
    reviews = CourseReview.query.filter_by(user_id=user.id, is_deleted=False).order_by(CourseReview.created_at.desc()).limit(30).all()
    received_likes = sum(post.like_count for post in posts) + sum(review.like_count for review in reviews)
    activities = _visible_activities(user, current_user)
    return api_response(
        {
            "user": serialize_user(user, include_private=user.id == current_user.id),
            "posts": [serialize_post(post) for post in posts],
            "reviews": [serialize_course_review(review) for review in reviews],
            "receivedLikes": received_likes,
            "friendState": _friend_state(current_user.id, user.id),
            "level": get_user_level(user.experience),
            "activities": [serialize_activity(activity, include_comments=True) for activity in activities],
            "visibilityLabels": {"public": "所有人可见", "friends": "仅好友可见", "private": "仅自己可见"},
        }
    )


@bp.patch("/me")
@api_login_required
def update_profile():
    payload = json_payload()
    nickname = str(payload.get("nickname", "")).strip()
    bio = str(payload.get("bio", "")).strip()
    campus_department = str(payload.get("campusDepartment") or payload.get("campus_department") or "").strip()
    grade = str(payload.get("grade", "")).strip()
    visibility = str(payload.get("defaultActivityVisibility", "")).strip()
    favorites_visibility = str(payload.get("favoritesVisibility", "")).strip()
    errors: dict[str, str] = {}
    if not (2 <= len(nickname) <= 40):
        errors["nickname"] = "昵称长度为 2-40 个字符。"
    if len(bio) > 180:
        errors["bio"] = "签名最多 180 字。"
    if campus_department and campus_department not in PROFILE_DEPARTMENTS:
        errors["campusDepartment"] = "请选择有效学院。"
    if grade and grade not in PROFILE_GRADES:
        errors["grade"] = "请选择有效年级。"
    if visibility not in {"public", "friends", "private"}:
        errors["defaultActivityVisibility"] = "请选择默认动态权限。"
    if favorites_visibility not in {"public", "private"}:
        errors["favoritesVisibility"] = "请选择收藏内容的可见权限。"
    if errors:
        return api_error("个人资料不完整。", 400, "VALIDATION_ERROR", errors)
    moderation_error = ensure_clean_content({"nickname": nickname, "bio": bio})
    if moderation_error:
        return moderation_error
    current_user.nickname = nickname
    current_user.bio = bio
    current_user.campus_department = campus_department
    current_user.grade = grade
    current_user.identity_verified = bool(campus_department and grade)
    current_user.default_activity_visibility = visibility
    current_user.favorites_visibility = favorites_visibility
    db.session.commit()
    return api_response(serialize_user(current_user, include_private=True), "个人设置已保存。")


@bp.get("/<int:user_id>/favorites")
@api_login_required
def favorites(user_id: int):
    user = User.query.get(user_id)
    if not user:
        return api_error("用户不存在。", 404, "NOT_FOUND")
    if not _can_view_favorites(user, current_user):
        return api_error("主人设置了访问权限。", 403, "FAVORITES_PRIVATE")
    rows = (
        PostFavorite.query.filter_by(user_id=user.id)
        .join(Post, PostFavorite.post_id == Post.id)
        .filter(Post.is_deleted.is_(False))
        .order_by(PostFavorite.created_at.desc())
        .limit(80)
        .all()
    )
    return api_response({"owner": serialize_user(user), "canView": True, "items": [_serialize_favorite(row) for row in rows]})


@bp.post("/me/avatar")
@api_login_required
def avatar():
    file = request.files.get("avatar")
    if not file:
        return api_error("请选择有效的头像图片。", 400, "VALIDATION_ERROR")
    first_avatar = not current_user.avatar
    try:
        current_user.avatar = save_upload(file, "avatars", current_app.config["AVATAR_MAX_SIZE"])
    except UploadError as exc:
        return api_error(str(exc), 400, "UPLOAD_ERROR")
    if first_avatar:
        add_experience(current_user, 5, "avatar_uploaded", "首次上传头像")
    db.session.commit()
    return api_response(serialize_user(current_user, include_private=True), "头像已更新。")


@bp.post("/me/cover")
@api_login_required
def cover():
    file = request.files.get("cover")
    if not file:
        return api_error("请选择有效的封面图片。", 400, "VALIDATION_ERROR")
    try:
        current_user.cover_image = save_upload(file, "covers", COVER_IMAGE_MAX_SIZE)
    except UploadError as exc:
        return api_error(str(exc), 400, "UPLOAD_ERROR")
    db.session.commit()
    return api_response(serialize_user(current_user, include_private=True), "主页封面已更新。")


@bp.post("/me/password")
@api_login_required
def password():
    payload = json_payload()
    old_password = str(payload.get("oldPassword", ""))
    new_password = str(payload.get("newPassword", ""))
    confirm_password = str(payload.get("confirmPassword", ""))
    email_code = str(payload.get("emailCode", "")).strip()
    if len(new_password) < 6 or new_password != confirm_password:
        return api_error("密码表单不完整。", 400, "VALIDATION_ERROR")
    if not current_user.check_password(old_password):
        return api_error("旧密码不正确。", 400, "VALIDATION_ERROR")
    try:
        verify_code(current_user.email or "", "change_password", email_code, current_user)
    except EmailVerificationError as exc:
        return api_error(str(exc), 400, "INVALID_EMAIL_CODE", {"emailCode": "验证码不正确或已过期。"})
    current_user.set_password(new_password)
    db.session.commit()
    return api_response(None, "密码已修改，请妥善保存。")


@bp.post("/me/password-code")
@api_login_required
def password_code():
    email = current_user.email or ""
    if email.endswith("@campus-bridge.local"):
        return api_error("该账号当前是虚拟邮箱，请先联系管理员维护真实邮箱。", 400, "VIRTUAL_EMAIL")
    try:
        data = create_and_send_code(email, "change_password", current_user)
    except EmailVerificationError as exc:
        return api_error(str(exc), 400, "VALIDATION_ERROR")
    except EmailDeliveryError as exc:
        db.session.rollback()
        return api_error(str(exc), 503, "EMAIL_SEND_FAILED")
    return api_response(data, "验证码已发送，请查收邮箱。")


@bp.post("/me/deactivation-request")
@api_login_required
def deactivation_request():
    if current_user.is_admin:
        return api_error("管理员账号不能申请注销。", 400, "ADMIN_DEACTIVATION_FORBIDDEN")
    payload = json_payload()
    reason = str(payload.get("reason", "")).strip()
    if not (6 <= len(reason) <= 300):
        return api_error("请填写 6-300 字的注销原因。", 400, "VALIDATION_ERROR")
    current_user.deactivation_requested = True
    current_user.deactivation_reason = reason
    current_user.deactivation_requested_at = utcnow()
    db.session.commit()
    return api_response(serialize_user(current_user, include_private=True), "注销申请已提交，等待管理员审核。")


@bp.post("/activities")
@api_login_required
def create_activity():
    permission_error = ensure_permission(can_post(current_user))
    if permission_error:
        return permission_error
    content = request.form.get("content", "").strip()
    visibility = request.form.get("visibility", "public").strip()
    if not (1 <= len(content) <= 1000) or visibility not in {"public", "friends", "private"}:
        return api_error("动态内容不符合要求。", 400, "VALIDATION_ERROR")
    moderation_error = ensure_clean_content({"content": content})
    if moderation_error:
        return moderation_error
    activity = PersonalActivity(author=current_user, content=content, visibility=visibility)
    db.session.add(activity)
    db.session.flush()
    try:
        images = save_multiple(request.files.getlist("images"), "activities", ACTIVITY_IMAGE_LIMIT, ACTIVITY_IMAGE_MAX_SIZE)
    except UploadError as exc:
        db.session.rollback()
        return api_error(str(exc), 400, "UPLOAD_ERROR")
    for image_path in images:
        db.session.add(PersonalActivityImage(activity=activity, image_path=image_path))
    add_experience(current_user, 5, "activity_created", "发布个人动态")
    db.session.commit()
    return api_response(serialize_activity(activity, include_comments=True), "动态已发布。", 201)


@bp.patch("/activities/<int:activity_id>")
@api_login_required
def update_activity(activity_id: int):
    activity = PersonalActivity.query.filter_by(id=activity_id, is_deleted=False).first()
    if not activity:
        return api_error("动态不存在。", 404, "NOT_FOUND")
    if activity.author_id != current_user.id:
        return api_error("你不能编辑这条动态。", 403, "FORBIDDEN")

    payload = json_payload()
    content = str(payload.get("content", activity.content)).strip()
    visibility = str(payload.get("visibility", activity.visibility)).strip()
    if not (1 <= len(content) <= 1000) or visibility not in {"public", "friends", "private"}:
        return api_error("动态内容不符合要求。", 400, "VALIDATION_ERROR")
    moderation_error = ensure_clean_content({"content": content})
    if moderation_error:
        return moderation_error

    activity.content = content
    activity.visibility = visibility
    db.session.commit()
    return api_response(serialize_activity(activity, include_comments=True), "动态已保存。")


@bp.post("/activities/<int:activity_id>/like")
@api_login_required
def like_activity(activity_id: int):
    activity = PersonalActivity.query.filter_by(id=activity_id, is_deleted=False).first()
    if not activity:
        return api_error("动态不存在。", 404, "NOT_FOUND")
    if not _can_view_activity(activity, current_user):
        return api_error("你没有查看这条动态的权限。", 403, "FORBIDDEN")
    existing = PersonalActivityLike.query.filter_by(activity_id=activity.id, user_id=current_user.id).first()
    if existing:
        db.session.delete(existing)
        message = "已取消点赞。"
    else:
        db.session.add(PersonalActivityLike(activity=activity, user=current_user))
        if activity.author_id != current_user.id:
            create_notification(activity.author, "activity_like", "你的动态收到了点赞", current_user.nickname, "user", current_user.id)
        message = "已点赞。"
    db.session.commit()
    return api_response({"likeCount": activity.like_count, "liked": activity.liked_by(current_user)}, message)


@bp.post("/activities/<int:activity_id>/comments")
@api_login_required
def comment_activity(activity_id: int):
    permission_error = ensure_permission(can_comment(current_user))
    if permission_error:
        return permission_error
    activity = PersonalActivity.query.filter_by(id=activity_id, is_deleted=False).first()
    if not activity:
        return api_error("动态不存在。", 404, "NOT_FOUND")
    if not _can_view_activity(activity, current_user):
        return api_error("你没有评论这条动态的权限。", 403, "FORBIDDEN")
    payload = json_payload()
    content = str(payload.get("content", "")).strip()
    parent_id = int_or_none(payload.get("parentId") or payload.get("parent_id"))
    reply_to_id = int_or_none(payload.get("replyToId") or payload.get("reply_to_id")) or parent_id
    if not (1 <= len(content) <= 500):
        return api_error("评论需为 1-500 字。", 400, "VALIDATION_ERROR")
    moderation_error = ensure_clean_content({"content": content})
    if moderation_error:
        return moderation_error
    parent = None
    notification_target = activity
    if parent_id:
        reply_target = PersonalActivityComment.query.filter_by(id=parent_id, activity_id=activity.id, is_deleted=False).first()
        if not reply_target:
            return api_error("回复对象不存在。", 404, "NOT_FOUND")
        parent = reply_target.parent if reply_target.parent_id else reply_target
        notification_target = reply_target
    reply_to = None
    if reply_to_id:
        reply_to = PersonalActivityComment.query.filter_by(id=reply_to_id, activity_id=activity.id, is_deleted=False).first()
        if not reply_to:
            return api_error("回复对象不存在。", 404, "NOT_FOUND")
        if parent and reply_to.parent_id and reply_to.parent_id != parent.id:
            return api_error("回复对象不属于同一条评论。", 400, "VALIDATION_ERROR")
    comment = PersonalActivityComment(activity=activity, author=current_user, parent=parent, reply_to=reply_to, content=content)
    db.session.add(comment)
    if isinstance(notification_target, PersonalActivityComment) and notification_target.author_id != current_user.id:
        create_notification(notification_target.author, "activity_comment", "有人回复了你的动态评论", current_user.nickname, "user", current_user.id)
    elif activity.author_id != current_user.id:
        create_notification(activity.author, "activity_comment", "有人评论了你的动态", current_user.nickname, "user", current_user.id)
    db.session.commit()
    return api_response(serialize_activity_comment(comment), "评论已发布。", 201)


@bp.delete("/activities/comments/<int:comment_id>")
@api_login_required
def delete_activity_comment(comment_id: int):
    comment = PersonalActivityComment.query.filter_by(id=comment_id, is_deleted=False).first()
    if not comment:
        return api_error("评论不存在。", 404, "NOT_FOUND")
    if comment.author_id != current_user.id and not current_user.is_admin:
        return api_error("你不能删除这条评论。", 403, "FORBIDDEN")
    comment.is_deleted = True
    db.session.commit()
    return api_response(None, "评论已删除。")


@bp.delete("/activities/<int:activity_id>")
@api_login_required
def delete_activity(activity_id: int):
    activity = PersonalActivity.query.filter_by(id=activity_id, is_deleted=False).first()
    if not activity:
        return api_error("动态不存在。", 404, "NOT_FOUND")
    if activity.author_id != current_user.id and not current_user.is_admin:
        return api_error("你不能删除这条动态。", 403, "FORBIDDEN")
    activity.is_deleted = True
    db.session.commit()
    return api_response(None, "动态已删除。")


@bp.post("/reports/<target_type>/<int:target_id>")
@api_login_required
def report(target_type: str, target_id: int):
    payload = json_payload()
    reason = str(payload.get("reason", "")).strip()
    description = str(payload.get("description", "")).strip()
    if reason not in REPORT_REASON_LABELS:
        return api_error("请选择举报类型。", 400, "VALIDATION_ERROR")
    if len(description) > 300:
        return api_error("举报说明最多 300 字。", 400, "VALIDATION_ERROR")

    if target_type == "user":
        target = User.query.get(target_id)
        if not target:
            return api_error("用户不存在。", 404, "NOT_FOUND")
        reported_user_id = target.id
        report_target_type = "user"
    elif target_type == "activity":
        target = PersonalActivity.query.filter_by(id=target_id, is_deleted=False).first()
        if not target:
            return api_error("动态不存在。", 404, "NOT_FOUND")
        if not _can_view_activity(target, current_user):
            return api_error("你没有举报这条动态的权限。", 403, "FORBIDDEN")
        reported_user_id = target.author_id
        report_target_type = "activity"
    elif target_type == "activity_comment":
        target = PersonalActivityComment.query.filter_by(id=target_id, is_deleted=False).first()
        if not target:
            return api_error("评论不存在。", 404, "NOT_FOUND")
        if not _can_view_activity(target.activity, current_user):
            return api_error("你没有举报这条评论的权限。", 403, "FORBIDDEN")
        reported_user_id = target.author_id
        report_target_type = "activity_comment"
    else:
        return api_error("暂不支持该举报对象。", 400, "UNSUPPORTED_TARGET")
    if reported_user_id == current_user.id:
        return api_error("不能举报自己或自己的内容。", 400, "SELF_REPORT")
    db.session.add(
        Report(
            reporter=current_user,
            reported_user_id=reported_user_id,
            target_type=report_target_type,
            target_id=target_id,
            reason=report_reason_label(reason),
            description=description,
        )
    )
    db.session.commit()
    return api_response(None, "举报已提交。", 201)
