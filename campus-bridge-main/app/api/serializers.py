from __future__ import annotations

from typing import Any

from flask_login import current_user

from ..models import (
    ChatMessage,
    Course,
    CourseReview,
    CourseReviewReply,
    Friendship,
    Notification,
    PersonalActivity,
    PersonalActivityComment,
    PersonalActivityImage,
    Post,
    PostCategory,
    PostComment,
    PostImage,
    Report,
    User,
)
from ..services.experience_service import get_user_level


def _format_dt(value):
    return value.isoformat() if value else None


def serialize_user(user: User | None, include_private: bool = False) -> dict[str, Any] | None:
    if not user:
        return None
    data = {
        "id": user.id,
        "username": user.username,
        "nickname": user.nickname,
        "avatar": user.avatar_url,
        "coverImage": user.cover_url,
        "bio": user.bio,
        "campusDepartment": user.campus_department,
        "grade": user.grade,
        "identityVerified": user.identity_verified,
        "role": user.role,
        "experience": user.experience,
        "level": get_user_level(user.experience),
        "themePreference": user.theme_preference,
        "notificationMutedTypes": [item.strip() for item in (user.notification_muted_types or "").split(",") if item.strip()],
        "defaultActivityVisibility": user.default_activity_visibility,
        "favoritesVisibility": user.favorites_visibility,
        "footballBadgeKey": user.badge_key,
        "footballBadgeUrl": user.badge_url,
        "accountActive": user.account_active,
        "createdAt": _format_dt(user.created_at),
        "isAdmin": user.is_admin,
    }
    if include_private:
        data.update(
            {
                "email": user.email,
                "deactivationRequested": user.deactivation_requested,
                "deactivationReason": user.deactivation_reason,
                "deactivationRequestedAt": _format_dt(user.deactivation_requested_at),
                "lastLoginDate": user.last_login_date.isoformat() if user.last_login_date else None,
            }
        )
    return data


def serialize_category(category: PostCategory) -> dict[str, Any]:
    return {
        "id": category.id,
        "name": category.name,
        "description": category.description,
        "icon": category.icon,
        "color": category.color,
        "sortOrder": category.sort_order,
    }


def serialize_post_image(image: PostImage) -> dict[str, Any]:
    return {"id": image.id, "url": image.url, "createdAt": _format_dt(image.created_at)}


def serialize_post_comment(comment: PostComment, depth: int = 0) -> dict[str, Any]:
    return {
        "id": comment.id,
        "postId": comment.post_id,
        "author": serialize_user(comment.author),
        "parentId": comment.parent_id,
        "replyToId": comment.reply_to_id,
        "replyTo": serialize_user(comment.reply_to.author) if comment.reply_to else None,
        "content": comment.content,
        "createdAt": _format_dt(comment.created_at),
        "isDeleted": comment.is_deleted,
        "likeCount": comment.like_count,
        "likedByCurrentUser": comment.liked_by(current_user),
        "depth": depth,
    }


def serialize_post(post: Post, include_comments: bool = False) -> dict[str, Any]:
    data = {
        "id": post.id,
        "author": serialize_user(post.author),
        "category": serialize_category(post.category),
        "title": post.title,
        "content": post.content,
        "tags": [tag.strip() for tag in (post.tags or "").split(",") if tag.strip()],
        "status": post.status,
        "isPinned": post.is_pinned,
        "isFeatured": post.is_featured,
        "isHighLike": bool(getattr(post, "_is_high_like", False)),
        "highLikeRank": getattr(post, "_high_like_rank", None),
        "createdAt": _format_dt(post.created_at),
        "updatedAt": _format_dt(post.updated_at),
        "isDeleted": post.is_deleted,
        "likeCount": post.like_count,
        "commentCount": post.comment_count,
        "likedByCurrentUser": post.liked_by(current_user),
        "favoritedByCurrentUser": post.favorited_by(current_user),
        "favoriteCount": post.favorites.count(),
        "images": [serialize_post_image(image) for image in post.images],
    }
    if include_comments:
        comments = (
            PostComment.query.filter_by(post_id=post.id, parent_id=None, is_deleted=False)
            .order_by(PostComment.created_at.asc())
            .all()
        )
        data["comments"] = [
            {
                **serialize_post_comment(comment),
                "replies": [serialize_post_comment(reply, depth=1) for reply in comment.replies.filter_by(is_deleted=False).order_by(PostComment.created_at.asc()).all()],
            }
            for comment in comments
        ]
    return data


def serialize_course(course: Course, include_reviews: bool = False, stats: dict[str, Any] | None = None) -> dict[str, Any]:
    stats = stats or {}
    average_score = stats["averageScore"] if "averageScore" in stats else course.average_score
    review_count = stats["reviewCount"] if "reviewCount" in stats else course.review_count
    data = {
        "id": course.id,
        "name": course.name,
        "teacher": course.teacher,
        "department": course.department,
        "semester": course.semester,
        "description": course.description,
        "imageUrl": course.image_url,
        "imagePath": course.image_value,
        "imageSource": course.image_source_url,
        "isDeleted": course.is_deleted,
        "createdAt": _format_dt(course.created_at),
        "averageScore": average_score,
        "reviewCount": review_count,
        "dimensionAverages": stats.get("dimensionAverages") or course_dimension_averages(course),
    }
    if include_reviews:
        latest_review = stats["latestReview"] if "latestReview" in stats else course.latest_review
        hot_review = stats["hotReview"] if "hotReview" in stats else course.hot_review
        review_like_counts = stats.get("reviewLikeCounts") or {}
        liked_review_ids = stats.get("likedReviewIds") or set()
        data["latestReview"] = (
            serialize_course_review(
                latest_review,
                like_count=review_like_counts.get(latest_review.id),
                liked_by_current_user=latest_review.id in liked_review_ids,
            )
            if latest_review
            else None
        )
        data["hotReview"] = (
            serialize_course_review(
                hot_review,
                like_count=review_like_counts.get(hot_review.id),
                liked_by_current_user=hot_review.id in liked_review_ids,
            )
            if hot_review
            else None
        )
    return data


def serialize_course_review(
    review: CourseReview,
    include_replies: bool = False,
    like_count: int | None = None,
    liked_by_current_user: bool | None = None,
    replies: list[CourseReviewReply] | None = None,
    reply_like_counts: dict[int, int] | None = None,
    liked_reply_ids: set[int] | None = None,
) -> dict[str, Any]:
    data = {
        "id": review.id,
        "courseId": review.course_id,
        "courseName": review.course.name if review.course else None,
        "author": anonymous_user(review.author) if review.is_anonymous else serialize_user(review.author),
        "realAuthorId": review.author.id if review.author else None,
        "score": review.score,
        "dimensions": {
            "interaction": review.interaction_score,
            "homework": review.homework_score,
            "recommendation": review.recommendation_score,
            "clarity": review.clarity_score,
            "practice": review.difficulty_score,
            "grading": review.grading_score,
        },
        "isAnonymous": review.is_anonymous,
        "content": review.content,
        "createdAt": _format_dt(review.created_at),
        "updatedAt": _format_dt(review.updated_at),
        "isDeleted": review.is_deleted,
        "likeCount": review.like_count if like_count is None else like_count,
        "likedByCurrentUser": review.liked_by(current_user) if liked_by_current_user is None else liked_by_current_user,
    }
    if include_replies:
        if replies is None:
            replies = review.replies.filter_by(is_deleted=False).order_by(CourseReviewReply.created_at.asc()).all()
        reply_like_counts = reply_like_counts or {}
        liked_reply_ids = liked_reply_ids or set()
        data["replies"] = [
            serialize_course_reply(
                reply,
                like_count=reply_like_counts.get(reply.id),
                liked_by_current_user=reply.id in liked_reply_ids,
            )
            for reply in replies
        ]
    return data


def anonymous_user(user: User | None) -> dict[str, Any] | None:
    if not user:
        return None
    return {
        "id": user.id,
        "username": "anonymous",
        "nickname": "匿名同学",
        "avatar": "/static/assets/avatars/default-0.svg",
        "coverImage": "",
        "bio": "",
        "campusDepartment": "",
        "grade": "",
        "identityVerified": False,
        "role": "user",
        "experience": 0,
        "level": get_user_level(0),
        "themePreference": "light",
        "notificationMutedTypes": [],
        "defaultActivityVisibility": "public",
        "accountActive": True,
        "createdAt": None,
        "isAdmin": False,
    }


def course_dimension_averages(course: Course) -> dict[str, float]:
    rows = course.reviews.filter_by(is_deleted=False).all()
    if not rows:
        return {"interaction": 0, "homework": 0, "recommendation": 0, "clarity": 0, "practice": 0, "grading": 0}
    total = len(rows)
    return {
        "interaction": round(sum(row.interaction_score for row in rows) / total, 1),
        "homework": round(sum(row.homework_score for row in rows) / total, 1),
        "recommendation": round(sum(row.recommendation_score for row in rows) / total, 1),
        "clarity": round(sum(row.clarity_score for row in rows) / total, 1),
        "practice": round(sum(row.difficulty_score for row in rows) / total, 1),
        "grading": round(sum(row.grading_score for row in rows) / total, 1),
    }


def serialize_course_reply(
    reply: CourseReviewReply,
    like_count: int | None = None,
    liked_by_current_user: bool | None = None,
) -> dict[str, Any]:
    return {
        "id": reply.id,
        "reviewId": reply.review_id,
        "courseId": reply.review.course_id if reply.review else None,
        "author": serialize_user(reply.author),
        "parentId": reply.parent_id,
        "replyToId": reply.reply_to_id,
        "replyTo": serialize_user(reply.reply_to.author) if reply.reply_to else None,
        "content": reply.content,
        "createdAt": _format_dt(reply.created_at),
        "isDeleted": reply.is_deleted,
        "likeCount": reply.like_count if like_count is None else like_count,
        "likedByCurrentUser": reply.liked_by(current_user) if liked_by_current_user is None else liked_by_current_user,
    }


def serialize_activity_comment(comment: PersonalActivityComment, depth: int = 0) -> dict[str, Any]:
    data = {
        "id": comment.id,
        "activityId": comment.activity_id,
        "author": serialize_user(comment.author),
        "parentId": comment.parent_id,
        "replyToId": comment.reply_to_id,
        "replyTo": serialize_user(comment.reply_to.author) if comment.reply_to else None,
        "content": comment.content,
        "createdAt": _format_dt(comment.created_at),
        "isDeleted": comment.is_deleted,
        "depth": depth,
    }
    if depth == 0:
        data["replies"] = [
            serialize_activity_comment(reply, depth=1)
            for reply in comment.replies.filter_by(is_deleted=False).order_by(PersonalActivityComment.created_at.asc()).all()
        ]
    return data


def serialize_activity(activity: PersonalActivity, include_comments: bool = False) -> dict[str, Any]:
    data = {
        "id": activity.id,
        "author": serialize_user(activity.author),
        "content": activity.content,
        "visibility": activity.visibility,
        "createdAt": _format_dt(activity.created_at),
        "updatedAt": _format_dt(activity.updated_at),
        "isDeleted": activity.is_deleted,
        "likeCount": activity.like_count,
        "commentCount": activity.comment_count,
        "likedByCurrentUser": activity.liked_by(current_user),
        "images": [{"id": image.id, "url": image.url, "createdAt": _format_dt(image.created_at)} for image in activity.images],
    }
    if include_comments:
        data["comments"] = [
            serialize_activity_comment(comment)
            for comment in activity.comments.filter_by(is_deleted=False, parent_id=None).order_by(PersonalActivityComment.created_at.asc()).all()
        ]
    return data


def serialize_friendship(row: Friendship) -> dict[str, Any]:
    return {
        "id": row.id,
        "userId": row.user_id,
        "friendId": row.friend_id,
        "friend": serialize_user(row.friend),
        "createdAt": _format_dt(row.created_at),
        "isDeleted": row.is_deleted,
    }


def serialize_message(message: ChatMessage) -> dict[str, Any]:
    attachment_name = (message.attachment_name or "").strip() or (message.image_path or "").rsplit("/", 1)[-1]
    return {
        "id": message.id,
        "senderId": message.sender_id,
        "receiverId": message.receiver_id,
        "sender": serialize_user(message.sender),
        "receiver": serialize_user(message.receiver),
        "content": message.content,
        "imageUrl": message.image_url,
        "attachmentUrl": message.attachment_url,
        "attachmentName": attachment_name,
        "attachmentMime": message.attachment_mime or "",
        "attachmentKind": message.attachment_kind,
        "messageType": message.message_type,
        "isRead": message.is_read,
        "deletedBySender": message.deleted_by_sender,
        "deletedByReceiver": message.deleted_by_receiver,
        "createdAt": _format_dt(message.created_at),
    }


def serialize_notification(notification: Notification) -> dict[str, Any]:
    return {
        "id": notification.id,
        "userId": notification.user_id,
        "type": notification.type,
        "title": notification.title,
        "content": notification.content,
        "targetType": notification.target_type,
        "targetId": notification.target_id,
        "isRead": notification.is_read,
        "createdAt": _format_dt(notification.created_at),
    }


def serialize_report(report: Report) -> dict[str, Any]:
    return {
        "id": report.id,
        "reporter": serialize_user(report.reporter),
        "reportedUser": serialize_user(report.reported_user),
        "targetType": report.target_type,
        "targetId": report.target_id,
        "reason": report.reason,
        "description": report.description,
        "status": report.status,
        "admin": serialize_user(report.admin),
        "adminNote": report.admin_note,
        "createdAt": _format_dt(report.created_at),
        "handledAt": _format_dt(report.handled_at),
    }
