from __future__ import annotations

from datetime import UTC, datetime, timedelta

from flask import Blueprint, current_app, request
from flask_login import current_user
from sqlalchemy import func, or_

from ..extensions import db
from ..models import Post, PostCategory, PostComment, PostCommentLike, PostFavorite, PostImage, PostLike, Report, User
from ..services.experience_service import add_experience
from ..services.notification_service import create_notification
from ..services.permission_service import can_comment, can_post
from ..services.upload_service import UploadError, save_multiple
from .serializers import serialize_category, serialize_post, serialize_post_comment
from .utils import api_error, api_login_required, api_response, ensure_clean_content, ensure_permission, int_or_none, json_payload, paginate_query


bp = Blueprint("api_forum", __name__)

HIGH_LIKE_MIN_COUNT = 20
HIGH_LIKE_TOP_LIMIT = 10


REPORT_REASON_LABELS = {
    "spam": "垃圾广告",
    "abuse": "辱骂攻击",
    "fraud": "涉嫌诈骗",
    "inappropriate": "不当内容",
    "privacy": "泄露隐私",
    "other": "其他",
}


def report_reason_label(value: str) -> str:
    return REPORT_REASON_LABELS.get(value, value)


def _high_like_post_ranks() -> dict[int, int]:
    like_count = func.count(PostLike.id)
    rows = (
        db.session.query(PostLike.post_id, like_count.label("like_total"))
        .join(Post, Post.id == PostLike.post_id)
        .filter(Post.is_deleted.is_(False))
        .group_by(PostLike.post_id)
        .having(like_count >= HIGH_LIKE_MIN_COUNT)
        .order_by(like_count.desc(), func.max(Post.created_at).desc())
        .limit(HIGH_LIKE_TOP_LIMIT)
        .all()
    )
    return {int(post_id): index + 1 for index, (post_id, _likes) in enumerate(rows)}


def _mark_high_like_posts(posts: list[Post], high_like_ranks: dict[int, int] | None = None) -> list[Post]:
    high_like_ranks = high_like_ranks or _high_like_post_ranks()
    for post in posts:
        rank = high_like_ranks.get(post.id)
        setattr(post, "_is_high_like", bool(rank))
        setattr(post, "_high_like_rank", rank)
    return posts


def _hot_posts():
    since = datetime.now(UTC).replace(tzinfo=None) - timedelta(hours=24)
    recent_likes = (
        db.session.query(PostLike.post_id.label("post_id"), func.count(PostLike.id).label("recent_likes"))
        .filter(PostLike.created_at >= since)
        .group_by(PostLike.post_id)
        .subquery()
    )
    recent_comments = (
        db.session.query(PostComment.post_id.label("post_id"), func.count(PostComment.id).label("recent_comments"))
        .filter(PostComment.is_deleted.is_(False), PostComment.created_at >= since)
        .group_by(PostComment.post_id)
        .subquery()
    )
    recent_like_count = func.coalesce(recent_likes.c.recent_likes, 0)
    recent_comment_count = func.coalesce(recent_comments.c.recent_comments, 0)
    rows = (
        db.session.query(Post, recent_like_count.label("like_total"), recent_comment_count.label("comment_total"))
        .outerjoin(recent_likes, recent_likes.c.post_id == Post.id)
        .outerjoin(recent_comments, recent_comments.c.post_id == Post.id)
        .filter(Post.is_deleted.is_(False))
        .order_by(recent_like_count.desc(), recent_comment_count.desc(), Post.created_at.desc())
        .limit(16)
        .all()
    )
    high_like_ranks = _high_like_post_ranks()
    ranked_posts = _mark_high_like_posts([post for post, _likes, _comments in rows], high_like_ranks)
    post_map = {post.id: post for post in ranked_posts}
    hot_items = [{"post": serialize_post(post_map.get(post.id, post)), "likes": int(likes or 0)} for post, likes, _comments in rows]
    seen_ids = {item["post"]["id"] for item in hot_items}
    if len(hot_items) < 16:
        fallback_posts = (
            Post.query.filter(Post.is_deleted.is_(False), ~Post.id.in_(seen_ids) if seen_ids else True)
            .order_by(Post.created_at.desc())
            .limit(16 - len(hot_items))
            .all()
        )
        hot_items.extend({"post": serialize_post(post), "likes": int(post.like_count or 0)} for post in _mark_high_like_posts(fallback_posts, high_like_ranks))
    return hot_items[:16]

@bp.get("/categories")
@api_login_required
def categories():
    rows = PostCategory.query.order_by(PostCategory.sort_order.asc()).all()
    return api_response([serialize_category(row) for row in rows])


@bp.get("/posts")
@api_login_required
def list_posts():
    q = request.args.get("q", "").strip()
    category_id = int_or_none(request.args.get("category") or request.args.get("categoryId") or request.args.get("category_id"))
    tag = request.args.get("tag", "").strip()
    sort = request.args.get("sort", "latest").strip()
    query = Post.query.filter_by(is_deleted=False).join(PostCategory).join(User, User.id == Post.author_id)
    if category_id:
        query = query.filter(Post.category_id == category_id)
    if tag:
        query = query.filter(Post.tags.ilike(f"%{tag}%"))
    if q:
        like = f"%{q}%"
        query = query.filter(
            or_(Post.title.ilike(like), Post.content.ilike(like), Post.tags.ilike(like), PostCategory.name.ilike(like), User.nickname.ilike(like))
        )
    if sort == "hot":
        like_counts = (
            db.session.query(PostLike.post_id.label("post_id"), func.count(PostLike.id).label("like_count"))
            .group_by(PostLike.post_id)
            .subquery()
        )
        query = query.outerjoin(like_counts, like_counts.c.post_id == Post.id).order_by(Post.is_pinned.desc(), func.coalesce(like_counts.c.like_count, 0).desc(), Post.created_at.desc())
    elif sort == "replies":
        comment_counts = (
            db.session.query(PostComment.post_id.label("post_id"), func.count(PostComment.id).label("comment_count"))
            .filter(PostComment.is_deleted.is_(False))
            .group_by(PostComment.post_id)
            .subquery()
        )
        query = query.outerjoin(comment_counts, comment_counts.c.post_id == Post.id).order_by(Post.is_pinned.desc(), func.coalesce(comment_counts.c.comment_count, 0).desc(), Post.created_at.desc())
    else:
        query = query.order_by(Post.is_pinned.desc(), Post.created_at.desc())
    posts, pagination = paginate_query(query)
    high_like_ranks = _high_like_post_ranks()
    _mark_high_like_posts(posts, high_like_ranks)
    data = {
        "posts": [serialize_post(post) for post in posts],
        "categories": [serialize_category(item) for item in PostCategory.query.order_by(PostCategory.sort_order.asc()).all()],
        "activeCategoryId": category_id,
        "q": q,
        "tag": tag,
        "sort": sort,
        "highLikeIds": list(high_like_ranks.keys()),
        "highLikeRanks": high_like_ranks,
        "pagination": pagination,
        "hotPosts": _hot_posts(),
    }
    return api_response(data)


@bp.post("/posts")
@api_login_required
def create_post():
    permission_error = ensure_permission(can_post(current_user))
    if permission_error:
        return permission_error

    title = request.form.get("title", "").strip()
    content = request.form.get("content", "").strip()
    tags = _normalize_tags(request.form.get("tags", ""))
    status = request.form.get("status", "open").strip() or "open"
    category_id = request.form.get("categoryId", type=int) or request.form.get("category_id", type=int)
    errors: dict[str, str] = {}
    if not PostCategory.query.get(category_id):
        errors["categoryId"] = "请选择帖子分类。"
    if not (2 <= len(title) <= 50):
        errors["title"] = "标题长度为 2-50 字。"
    if not (1 <= len(content) <= 2000):
        errors["content"] = "正文需为 1-2000 字。"
    if len(tags) > 160:
        errors["tags"] = "标签总长度最多 160 字。"
    if status not in {"open", "solved"}:
        errors["status"] = "帖子状态不正确。"
    if errors:
        return api_error("发布信息不完整。", 400, "VALIDATION_ERROR", errors)
    moderation_error = ensure_clean_content({"title": title, "content": content, "tags": tags})
    if moderation_error:
        return moderation_error

    post = Post(author=current_user, category_id=category_id, title=title, content=content, tags=tags, status=status)
    db.session.add(post)
    db.session.flush()
    try:
        images = save_multiple(request.files.getlist("images"), "posts", current_app.config["POST_IMAGE_LIMIT"], current_app.config["POST_IMAGE_MAX_SIZE"])
    except UploadError as exc:
        db.session.rollback()
        return api_error(str(exc), 400, "UPLOAD_ERROR")
    for path in images:
        db.session.add(PostImage(post=post, image_path=path))
    add_experience(current_user, 10, "post_created", f"发布帖子：{post.title}")
    db.session.commit()
    return api_response(serialize_post(post, include_comments=True), "发布成功。", 201)


@bp.get("/posts/<int:post_id>")
@api_login_required
def detail(post_id: int):
    post = Post.query.filter_by(id=post_id, is_deleted=False).first()
    if not post:
        return api_error("帖子不存在。", 404, "NOT_FOUND")
    return api_response(serialize_post(post, include_comments=True))


@bp.patch("/posts/<int:post_id>")
@api_login_required
def update_post(post_id: int):
    post = Post.query.filter_by(id=post_id, is_deleted=False).first()
    if not post:
        return api_error("帖子不存在。", 404, "NOT_FOUND")
    if post.author_id != current_user.id and not current_user.is_admin:
        return api_error("你不能编辑这条帖子。", 403, "FORBIDDEN")

    payload = json_payload()
    title = str(payload.get("title", post.title)).strip()
    content = str(payload.get("content", post.content)).strip()
    tags = _normalize_tags(str(payload.get("tags", post.tags or "")))
    status = str(payload.get("status", post.status or "open")).strip()
    category_id = int_or_none(payload.get("categoryId") or payload.get("category_id")) or post.category_id
    errors: dict[str, str] = {}
    if not PostCategory.query.get(category_id):
        errors["categoryId"] = "请选择帖子分类。"
    if not (2 <= len(title) <= 50):
        errors["title"] = "标题长度为 2-50 字。"
    if not (1 <= len(content) <= 2000):
        errors["content"] = "正文需为 1-2000 字。"
    if len(tags) > 160:
        errors["tags"] = "标签总长度最多 160 字。"
    if status not in {"open", "solved"}:
        errors["status"] = "帖子状态不正确。"
    if errors:
        return api_error("帖子信息不完整。", 400, "VALIDATION_ERROR", errors)
    moderation_error = ensure_clean_content({"title": title, "content": content, "tags": tags})
    if moderation_error:
        return moderation_error

    uploaded_files = request.files.getlist("images")
    has_new_images = any(file and file.filename for file in uploaded_files)
    if has_new_images:
        try:
            images = save_multiple(uploaded_files, "posts", current_app.config["POST_IMAGE_LIMIT"], current_app.config["POST_IMAGE_MAX_SIZE"])
        except UploadError as exc:
            return api_error(str(exc), 400, "UPLOAD_ERROR")
    else:
        images = []

    post.category_id = category_id
    post.title = title
    post.content = content
    post.tags = tags
    post.status = status
    if has_new_images:
        for image in post.images.all():
            db.session.delete(image)
        for path in images:
            db.session.add(PostImage(post=post, image_path=path))
    db.session.commit()
    return api_response(serialize_post(post, include_comments=True), "帖子已保存。")


@bp.delete("/posts/<int:post_id>")
@api_login_required
def delete_post(post_id: int):
    post = Post.query.filter_by(id=post_id, is_deleted=False).first()
    if not post:
        return api_error("帖子不存在。", 404, "NOT_FOUND")
    if post.author_id != current_user.id and not current_user.is_admin:
        return api_error("你不能删除这条帖子。", 403, "FORBIDDEN")
    post.is_deleted = True
    db.session.commit()
    return api_response(None, "帖子已删除。")


@bp.post("/posts/<int:post_id>/comments")
@api_login_required
def comment(post_id: int):
    permission_error = ensure_permission(can_comment(current_user))
    if permission_error:
        return permission_error
    post = Post.query.filter_by(id=post_id, is_deleted=False).first()
    if not post:
        return api_error("帖子不存在。", 404, "NOT_FOUND")
    payload = json_payload()
    content = str(payload.get("content", "")).strip()
    parent_id = int_or_none(payload.get("parentId") or payload.get("parent_id"))
    reply_to_id = int_or_none(payload.get("replyToId") or payload.get("reply_to_id")) or parent_id
    if not (1 <= len(content) <= 800):
        return api_error("评论内容需为 1-800 字。", 400, "VALIDATION_ERROR", {"content": "评论内容不符合要求。"})
    moderation_error = ensure_clean_content({"content": content})
    if moderation_error:
        return moderation_error

    parent = None
    notification_target = None
    if reply_to_id:
        reply_target = PostComment.query.filter_by(id=reply_to_id, post_id=post.id, is_deleted=False).first()
        if not reply_target:
            return api_error("回复对象不存在。", 404, "NOT_FOUND")
        parent = reply_target.parent if reply_target.parent_id else reply_target
        if parent_id and parent.id != parent_id:
            return api_error("回复对象已变化，请重新选择要回复的评论。", 400, "VALIDATION_ERROR")
        notification_target = reply_target

    comment_obj = PostComment(post=post, author=current_user, parent=parent, reply_to=notification_target, content=content)
    db.session.add(comment_obj)
    if notification_target and notification_target.author_id != current_user.id:
        create_notification(notification_target.author, "reply", "有人回复了你的评论", current_user.nickname, "post", post.id)
    elif post.author_id != current_user.id:
        create_notification(post.author, "comment", "有人评论了你的帖子", post.title, "post", post.id)
    db.session.commit()
    return api_response(serialize_post_comment(comment_obj), "评论已发布。", 201)


@bp.post("/posts/<int:post_id>/like")
@api_login_required
def like_post(post_id: int):
    post = Post.query.filter_by(id=post_id, is_deleted=False).first()
    if not post:
        return api_error("帖子不存在。", 404, "NOT_FOUND")
    existing = PostLike.query.filter_by(post_id=post.id, user_id=current_user.id).first()
    if existing:
        db.session.delete(existing)
        message = "已取消点赞。"
    else:
        db.session.add(PostLike(post=post, user=current_user))
        if post.author_id != current_user.id:
            add_experience(post.author, 2, "post_like_received", f"帖子被点赞：{post.title}")
            create_notification(post.author, "like", "你的帖子收到了点赞", post.title, "post", post.id)
        message = "已点赞。"
    db.session.commit()
    return api_response({"likeCount": post.like_count, "liked": post.liked_by(current_user)}, message)


@bp.post("/posts/<int:post_id>/favorite")
@api_login_required
def favorite_post(post_id: int):
    post = Post.query.filter_by(id=post_id, is_deleted=False).first()
    if not post:
        return api_error("帖子不存在。", 404, "NOT_FOUND")
    existing = PostFavorite.query.filter_by(post_id=post.id, user_id=current_user.id).first()
    if existing:
        db.session.delete(existing)
        message = "已取消收藏。"
    else:
        db.session.add(PostFavorite(post=post, user=current_user))
        message = "已收藏。"
    db.session.commit()
    return api_response({"favoriteCount": post.favorites.count(), "favorited": post.favorited_by(current_user)}, message)


def _normalize_tags(value: str) -> str:
    raw_tags = [tag.strip().lstrip("#") for tag in value.replace("，", ",").replace("、", ",").split(",")]
    tags: list[str] = []
    for tag in raw_tags:
        if not tag or tag in tags:
            continue
        tags.append(tag[:16])
    return ",".join(tags[:6])


@bp.post("/comments/<int:comment_id>/like")
@api_login_required
def like_comment(comment_id: int):
    comment_obj = PostComment.query.filter_by(id=comment_id, is_deleted=False).first()
    if not comment_obj:
        return api_error("评论不存在。", 404, "NOT_FOUND")
    existing = PostCommentLike.query.filter_by(comment_id=comment_obj.id, user_id=current_user.id).first()
    if existing:
        db.session.delete(existing)
        message = "已取消点赞。"
    else:
        db.session.add(PostCommentLike(comment=comment_obj, user=current_user))
        if comment_obj.author_id != current_user.id:
            add_experience(comment_obj.author, 1, "comment_like_received", "评论被点赞")
            create_notification(comment_obj.author, "like", "你的评论收到了点赞", comment_obj.content[:60], "post", comment_obj.post_id)
        message = "已点赞。"
    db.session.commit()
    return api_response({"likeCount": comment_obj.like_count, "liked": comment_obj.liked_by(current_user)}, message)


@bp.delete("/comments/<int:comment_id>")
@api_login_required
def delete_comment(comment_id: int):
    comment_obj = PostComment.query.filter_by(id=comment_id, is_deleted=False).first()
    if not comment_obj:
        return api_error("评论不存在。", 404, "NOT_FOUND")
    if comment_obj.author_id != current_user.id and not current_user.is_admin:
        return api_error("你不能删除这条评论。", 403, "FORBIDDEN")
    comment_obj.is_deleted = True
    db.session.commit()
    return api_response(None, "评论已删除。")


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

    reported_user_id = None
    if target_type == "post":
        target = Post.query.filter_by(id=target_id, is_deleted=False).first()
        reported_user_id = target.author_id if target else None
    elif target_type == "post_comment":
        target = PostComment.query.filter_by(id=target_id, is_deleted=False).first()
        reported_user_id = target.author_id if target else None
    elif target_type == "user":
        target = User.query.get(target_id)
        reported_user_id = target.id if target else None
    else:
        return api_error("暂不支持该举报对象。", 400, "UNSUPPORTED_TARGET")
    if not reported_user_id:
        return api_error("举报对象不存在。", 404, "NOT_FOUND")
    if reported_user_id == current_user.id:
        return api_error("不能举报自己的内容。", 400, "SELF_REPORT")

    db.session.add(
        Report(
            reporter=current_user,
            reported_user_id=reported_user_id,
            target_type=target_type,
            target_id=target_id,
            reason=report_reason_label(reason),
            description=description,
        )
    )
    db.session.commit()
    return api_response(None, "举报已提交，管理员会尽快处理。", 201)
