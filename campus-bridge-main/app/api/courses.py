from __future__ import annotations

from flask import Blueprint, current_app, request
from flask_login import current_user
from sqlalchemy import func, or_
from sqlalchemy.orm import joinedload
from sqlalchemy.exc import IntegrityError

from ..extensions import db
from ..models import Course, CourseReview, CourseReviewLike, CourseReviewReply, CourseReviewReplyLike, Report
from ..services.upload_service import UploadError, save_upload
from ..services.experience_service import add_experience
from ..services.notification_service import create_notification
from ..services.permission_service import can_comment, can_review_course
from .forum import REPORT_REASON_LABELS, report_reason_label
from .serializers import serialize_course, serialize_course_reply, serialize_course_review
from .utils import api_admin_required, api_error, api_login_required, api_response, ensure_clean_content, ensure_permission, int_or_none, json_payload, paginate_query, pagination_args


bp = Blueprint("api_courses", __name__)


def _course_stats(course_ids: list[int]) -> dict[int, dict]:
    if not course_ids:
        return {}
    empty_dimensions = {"interaction": 0, "homework": 0, "recommendation": 0, "clarity": 0, "practice": 0, "grading": 0}
    stats = {
        course_id: {
            "averageScore": 0.0,
            "reviewCount": 0,
            "dimensionAverages": dict(empty_dimensions),
            "latestReview": None,
            "hotReview": None,
            "reviewLikeCounts": {},
            "likedReviewIds": set(),
        }
        for course_id in course_ids
    }

    aggregates = (
        db.session.query(
            CourseReview.course_id,
            func.count(CourseReview.id),
            func.avg(CourseReview.score),
            func.avg(CourseReview.interaction_score),
            func.avg(CourseReview.homework_score),
            func.avg(CourseReview.recommendation_score),
            func.avg(CourseReview.clarity_score),
            func.avg(CourseReview.difficulty_score),
            func.avg(CourseReview.grading_score),
        )
        .filter(CourseReview.course_id.in_(course_ids), CourseReview.is_deleted.is_(False))
        .group_by(CourseReview.course_id)
        .all()
    )
    for course_id, review_count, average_score, interaction, homework, recommendation, clarity, practice, grading in aggregates:
        stats[course_id]["reviewCount"] = int(review_count or 0)
        stats[course_id]["averageScore"] = round(float(average_score or 0), 1)
        stats[course_id]["dimensionAverages"] = {
            "interaction": round(float(interaction or 0), 1),
            "homework": round(float(homework or 0), 1),
            "recommendation": round(float(recommendation or 0), 1),
            "clarity": round(float(clarity or 0), 1),
            "practice": round(float(practice or 0), 1),
            "grading": round(float(grading or 0), 1),
        }

    review_rows = (
        db.session.query(
            CourseReview.id,
            CourseReview.course_id,
            CourseReview.created_at,
            func.count(CourseReviewLike.id).label("like_count"),
        )
        .outerjoin(CourseReviewLike, CourseReviewLike.review_id == CourseReview.id)
        .filter(CourseReview.course_id.in_(course_ids), CourseReview.is_deleted.is_(False))
        .group_by(CourseReview.id, CourseReview.course_id, CourseReview.created_at)
        .all()
    )

    like_counts: dict[int, int] = {}
    for review_id, course_id, created_at, like_count in review_rows:
        row = stats[course_id]
        like_counts[review_id] = int(like_count or 0)
        if row.get("_latestCreatedAt") is None or created_at > row["_latestCreatedAt"]:
            row["_latestReviewId"] = review_id
            row["_latestCreatedAt"] = created_at
        if row.get("_hotReviewId") is None or (like_counts[review_id], created_at) > (
            row.get("_hotLikeCount", 0),
            row.get("_hotCreatedAt"),
        ):
            row["_hotReviewId"] = review_id
            row["_hotLikeCount"] = like_counts[review_id]
            row["_hotCreatedAt"] = created_at

    selected_review_ids = {
        review_id
        for row in stats.values()
        for review_id in (row.get("_latestReviewId"), row.get("_hotReviewId"))
        if review_id
    }
    selected_reviews = (
        CourseReview.query.options(joinedload(CourseReview.author), joinedload(CourseReview.course))
        .filter(CourseReview.id.in_(selected_review_ids))
        .all()
    ) if selected_review_ids else []
    review_map = {review.id: review for review in selected_reviews}
    liked_ids = {
        review_id
        for (review_id,) in db.session.query(CourseReviewLike.review_id)
        .filter(CourseReviewLike.review_id.in_(selected_review_ids), CourseReviewLike.user_id == current_user.id)
        .all()
    } if selected_review_ids and current_user.is_authenticated else set()

    for row in stats.values():
        for key in ("latestReview", "hotReview"):
            review_id = row.get(f"_{key[0:-6].lower()}ReviewId")
            if not review_id:
                continue
            row[key] = review_map.get(review_id)
            row["reviewLikeCounts"][review_id] = like_counts.get(review_id, 0)
            if review_id in liked_ids:
                row["likedReviewIds"].add(review_id)

    return stats


def _serialize_course_list(courses: list[Course], include_reviews: bool = True) -> list[dict]:
    stats = _course_stats([course.id for course in courses])
    return [serialize_course(course, include_reviews=include_reviews, stats=stats.get(course.id)) for course in courses]


def _serialize_course_reviews(reviews: list[CourseReview], include_replies: bool = True) -> list[dict]:
    review_ids = [review.id for review in reviews]
    review_like_counts = dict(
        db.session.query(CourseReviewLike.review_id, func.count(CourseReviewLike.id))
        .filter(CourseReviewLike.review_id.in_(review_ids))
        .group_by(CourseReviewLike.review_id)
        .all()
    ) if review_ids else {}
    liked_review_ids = {
        review_id
        for (review_id,) in db.session.query(CourseReviewLike.review_id)
        .filter(CourseReviewLike.review_id.in_(review_ids), CourseReviewLike.user_id == current_user.id)
        .all()
    } if review_ids and current_user.is_authenticated else set()

    replies_by_review: dict[int, list[CourseReviewReply]] = {review.id: [] for review in reviews}
    reply_like_counts: dict[int, int] = {}
    liked_reply_ids: set[int] = set()
    if include_replies and review_ids:
        replies = (
            CourseReviewReply.query.options(
                joinedload(CourseReviewReply.author),
                joinedload(CourseReviewReply.reply_to).joinedload(CourseReviewReply.author),
                joinedload(CourseReviewReply.review),
            )
            .filter(CourseReviewReply.review_id.in_(review_ids), CourseReviewReply.is_deleted.is_(False))
            .order_by(CourseReviewReply.created_at.asc())
            .all()
        )
        for reply_obj in replies:
            replies_by_review.setdefault(reply_obj.review_id, []).append(reply_obj)

        reply_ids = [reply_obj.id for reply_obj in replies]
        reply_like_counts = dict(
            db.session.query(CourseReviewReplyLike.reply_id, func.count(CourseReviewReplyLike.id))
            .filter(CourseReviewReplyLike.reply_id.in_(reply_ids))
            .group_by(CourseReviewReplyLike.reply_id)
            .all()
        ) if reply_ids else {}
        liked_reply_ids = {
            reply_id
            for (reply_id,) in db.session.query(CourseReviewReplyLike.reply_id)
            .filter(CourseReviewReplyLike.reply_id.in_(reply_ids), CourseReviewReplyLike.user_id == current_user.id)
            .all()
        } if reply_ids and current_user.is_authenticated else set()

    return [
        serialize_course_review(
            review_obj,
            include_replies=include_replies,
            like_count=review_like_counts.get(review_obj.id),
            liked_by_current_user=review_obj.id in liked_review_ids,
            replies=replies_by_review.get(review_obj.id, []),
            reply_like_counts=reply_like_counts,
            liked_reply_ids=liked_reply_ids,
        )
        for review_obj in reviews
    ]


def _course_detail_stats(course_id: int) -> dict:
    row = (
        db.session.query(
            func.count(CourseReview.id),
            func.avg(CourseReview.score),
            func.avg(CourseReview.interaction_score),
            func.avg(CourseReview.homework_score),
            func.avg(CourseReview.recommendation_score),
            func.avg(CourseReview.clarity_score),
            func.avg(CourseReview.difficulty_score),
            func.avg(CourseReview.grading_score),
        )
        .filter(CourseReview.course_id == course_id, CourseReview.is_deleted.is_(False))
        .one()
    )
    review_count, average_score, interaction, homework, recommendation, clarity, practice, grading = row
    return {
        "averageScore": round(float(average_score or 0), 1),
        "reviewCount": int(review_count or 0),
        "dimensionAverages": {
            "interaction": round(float(interaction or 0), 1),
            "homework": round(float(homework or 0), 1),
            "recommendation": round(float(recommendation or 0), 1),
            "clarity": round(float(clarity or 0), 1),
            "practice": round(float(practice or 0), 1),
            "grading": round(float(grading or 0), 1),
        },
    }


def _read_review_dimensions(payload: dict) -> tuple[dict[str, int | bool] | None, dict[str, str]]:
    dimension_payload = payload.get("dimensions") if isinstance(payload.get("dimensions"), dict) else payload
    mapping = {
        "interaction_score": ("interaction", "课堂互动"),
        "homework_score": ("homework", "作业压力"),
        "recommendation_score": ("recommendation", "推荐指数"),
        "clarity_score": ("clarity", "内容清晰"),
        "difficulty_score": ("practice", "实践含量"),
        "grading_score": ("grading", "给分透明"),
    }
    data: dict[str, int | bool] = {}
    errors: dict[str, str] = {}
    for model_key, (payload_key, label) in mapping.items():
        raw_value = dimension_payload.get(payload_key, dimension_payload.get(model_key, 3))
        try:
            value = int(raw_value)
        except (TypeError, ValueError):
            errors[payload_key] = f"{label}必须是 1-5 分。"
            continue
        if not 1 <= value <= 5:
            errors[payload_key] = f"{label}必须是 1-5 分。"
        data[model_key] = value
    data["is_anonymous"] = bool(payload.get("isAnonymous", payload.get("is_anonymous", False)))
    return (None if errors else data), errors


@bp.get("")
@api_login_required
def index():
    q = request.args.get("q", "").strip()
    sort = request.args.get("sort", "latest")
    semester = request.args.get("semester", "").strip()
    query = Course.query.filter_by(is_deleted=False)
    if q:
        like = f"%{q}%"
        query = query.filter(or_(Course.name.ilike(like), Course.teacher.ilike(like), Course.department.ilike(like)))
    if semester:
        query = query.filter(Course.semester == semester)
    all_courses = query.all()
    stats = _course_stats([course.id for course in all_courses])
    if sort == "score":
        all_courses.sort(key=lambda course: stats.get(course.id, {}).get("averageScore", 0), reverse=True)
    elif sort == "reviews":
        all_courses.sort(key=lambda course: stats.get(course.id, {}).get("reviewCount", 0), reverse=True)
    else:
        all_courses.sort(key=lambda course: course.created_at, reverse=True)
    page, page_size = pagination_args(default_page_size=6, max_page_size=30)
    total = len(all_courses)
    page_count = max(1, (total + page_size - 1) // page_size)
    page = min(page, page_count)
    start = (page - 1) * page_size
    courses = all_courses[start : start + page_size]
    pagination = {"page": page, "pageSize": page_size, "total": total, "pageCount": page_count}
    return api_response(
        {
            "courses": [serialize_course(course, include_reviews=True, stats=stats.get(course.id)) for course in courses],
            "q": q,
            "sort": sort,
            "semester": semester,
            "semesters": [row[0] for row in db.session.query(Course.semester).filter(Course.is_deleted.is_(False), Course.semester != "").distinct().order_by(Course.semester.desc()).all()],
            "pagination": pagination,
        }
    )


def _clean_course_payload(payload: dict):
    name = str(payload.get("name", "")).strip()
    teacher = str(payload.get("teacher", "")).strip()
    department = str(payload.get("department", "")).strip()
    semester = str(payload.get("semester", "")).strip()
    description = str(payload.get("description", "")).strip()
    image_path = str(payload.get("imagePath") or payload.get("image_path") or "").strip()
    image_source = str(payload.get("imageSource") or payload.get("image_source") or "").strip()
    errors = {}
    if not (2 <= len(name) <= 80):
        errors["name"] = "课程名称需为 2-80 个字符。"
    if not (2 <= len(teacher) <= 40):
        errors["teacher"] = "任课老师需为 2-40 个字符。"
    if len(department) > 80:
        errors["department"] = "院系最多 80 个字符。"
    if len(semester) > 40:
        errors["semester"] = "学期最多 40 个字符。"
    if len(description) > 1000:
        errors["description"] = "课程说明最多 1000 个字符。"
    if len(image_path) > 500:
        errors["imagePath"] = "图片地址最多 500 个字符。"
    if len(image_source) > 500:
        errors["imageSource"] = "图片来源最多 500 个字符。"
    if errors:
        return None, api_error("课程信息不符合要求。", 400, "VALIDATION_ERROR", errors)
    return {
        "name": name,
        "teacher": teacher,
        "department": department,
        "semester": semester,
        "description": description,
        "image_path": image_path,
        "image_source": image_source,
    }, None


@bp.get("/admin")
@api_admin_required
def admin_index():
    q = request.args.get("q", "").strip()
    include_deleted = request.args.get("includeDeleted", "1") != "0"
    course_status = request.args.get("courseStatus", "").strip()
    query = Course.query
    if course_status == "active":
        query = query.filter_by(is_deleted=False)
    elif course_status == "deleted":
        query = query.filter_by(is_deleted=True)
    elif not include_deleted:
        query = query.filter_by(is_deleted=False)
    if q:
        like = f"%{q}%"
        query = query.filter(or_(Course.name.ilike(like), Course.teacher.ilike(like), Course.department.ilike(like)))
    courses, pagination = paginate_query(query.order_by(Course.created_at.desc()))
    return api_response({"courses": _serialize_course_list(courses), "q": q, "courseStatus": course_status or "all", "pagination": pagination})


@bp.post("")
@api_admin_required
def create_course():
    data, error = _clean_course_payload(json_payload())
    if error:
        return error
    course = Course(**data)
    file = request.files.get("image")
    if file and file.filename:
        try:
            course.image_path = save_upload(file, "courses", current_app.config["COURSE_IMAGE_MAX_SIZE"]) or course.image_path
        except UploadError as exc:
            return api_error(str(exc), 400, "UPLOAD_ERROR")
    db.session.add(course)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return api_error("同一位老师的同名课程已存在。", 409, "CONFLICT")
    return api_response(serialize_course(course, include_reviews=True), "课程已新增。", 201)


@bp.patch("/<int:course_id>")
@api_admin_required
def update_course(course_id: int):
    course = Course.query.get(course_id)
    if not course:
        return api_error("课程不存在。", 404, "NOT_FOUND")
    payload = json_payload()
    data, error = _clean_course_payload(payload)
    if error:
        return error
    if "imagePath" not in payload and "image_path" not in payload:
        data.pop("image_path", None)
    for key, value in data.items():
        setattr(course, key, value)
    if "isDeleted" in payload or "is_deleted" in payload:
        course.is_deleted = str(payload.get("isDeleted") or payload.get("is_deleted")).lower() in {"1", "true", "yes", "on"}
    file = request.files.get("image")
    if file and file.filename:
        try:
            course.image_path = save_upload(file, "courses", current_app.config["COURSE_IMAGE_MAX_SIZE"]) or course.image_path
        except UploadError as exc:
            return api_error(str(exc), 400, "UPLOAD_ERROR")
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return api_error("同一位老师的同名课程已存在。", 409, "CONFLICT")
    return api_response(serialize_course(course, include_reviews=True), "课程信息已保存。")


@bp.delete("/<int:course_id>")
@api_admin_required
def delete_course(course_id: int):
    course = Course.query.get(course_id)
    if not course:
        return api_error("课程不存在。", 404, "NOT_FOUND")
    course.is_deleted = True
    db.session.commit()
    return api_response(None, "课程已删除。")


@bp.get("/<int:course_id>")
@api_login_required
def detail(course_id: int):
    course = Course.query.get(course_id)
    if not course:
        return api_error("课程不存在。", 404, "NOT_FOUND")
    existing = CourseReview.query.filter_by(course_id=course.id, user_id=current_user.id).first()
    distribution = {score: 0 for score in range(10, 0, -1)}
    for score, count in (
        db.session.query(CourseReview.score, func.count(CourseReview.id))
        .filter_by(course_id=course.id, is_deleted=False)
        .group_by(CourseReview.score)
        .all()
    ):
        distribution[score] = count
    reviews = (
        CourseReview.query.options(joinedload(CourseReview.author), joinedload(CourseReview.course))
        .filter_by(course_id=course.id, is_deleted=False)
        .order_by(CourseReview.created_at.desc())
        .all()
    )
    return api_response(
        {
            "course": serialize_course(course, stats=_course_detail_stats(course.id)),
            "existingReview": _serialize_course_reviews([existing], include_replies=False)[0] if existing else None,
            "distribution": distribution,
            "reviews": _serialize_course_reviews(reviews, include_replies=True),
        }
    )


@bp.post("/<int:course_id>/reviews")
@api_login_required
def review(course_id: int):
    permission_error = ensure_permission(can_review_course(current_user))
    if permission_error:
        return permission_error
    course = Course.query.get(course_id)
    if not course:
        return api_error("课程不存在。", 404, "NOT_FOUND")
    payload = json_payload()
    try:
        score = int(payload.get("score"))
    except (TypeError, ValueError):
        return api_error("评分必须是 1-10 分。", 400, "VALIDATION_ERROR", {"score": "评分必须是数字。"})
    content = str(payload.get("content", "")).strip()
    if score < 1 or score > 10 or not (2 <= len(content) <= 1000):
        return api_error("评分或评价内容不符合要求。", 400, "VALIDATION_ERROR")
    dimensions, dimension_errors = _read_review_dimensions(payload)
    if dimension_errors:
        return api_error("评价维度不符合要求。", 400, "VALIDATION_ERROR", dimension_errors)
    moderation_error = ensure_clean_content({"content": content})
    if moderation_error:
        return moderation_error

    existing = CourseReview.query.filter_by(course_id=course.id, user_id=current_user.id).first()
    if existing:
        existing.score = score
        existing.content = content
        for key, value in (dimensions or {}).items():
            setattr(existing, key, value)
        existing.is_deleted = False
        message = "课程评价已更新。"
        status = 200
        result = existing
    else:
        result = CourseReview(course=course, author=current_user, score=score, content=content, **(dimensions or {}))
        db.session.add(result)
        add_experience(current_user, 10, "course_review_created", f"评价课程：{course.name}")
        message = "课程评价已提交，经验 +10。"
        status = 201
    db.session.commit()
    return api_response(serialize_course_review(result, include_replies=True), message, status)


@bp.post("/reviews/<int:review_id>/replies")
@api_login_required
def reply(review_id: int):
    permission_error = ensure_permission(can_comment(current_user))
    if permission_error:
        return permission_error
    review_obj = CourseReview.query.filter_by(id=review_id, is_deleted=False).first()
    if not review_obj:
        return api_error("课程评价不存在。", 404, "NOT_FOUND")
    payload = json_payload()
    content = str(payload.get("content", "")).strip()
    parent_id = int_or_none(payload.get("parentId") or payload.get("parent_id"))
    reply_to_id = int_or_none(payload.get("replyToId") or payload.get("reply_to_id")) or parent_id
    if not (1 <= len(content) <= 500):
        return api_error("回复内容需为 1-500 字。", 400, "VALIDATION_ERROR")
    moderation_error = ensure_clean_content({"content": content})
    if moderation_error:
        return moderation_error

    parent = None
    notification_target = None
    if reply_to_id:
        reply_target = CourseReviewReply.query.filter_by(id=reply_to_id, review_id=review_obj.id, is_deleted=False).first()
        if not reply_target:
            return api_error("回复对象不存在。", 404, "NOT_FOUND")
        parent = reply_target.parent if reply_target.parent_id else reply_target
        if parent_id and parent.id != parent_id:
            return api_error("回复对象已变化，请重新选择要回复的课程评价回复。", 400, "VALIDATION_ERROR")
        notification_target = reply_target

    reply_obj = CourseReviewReply(review=review_obj, author=current_user, parent=parent, reply_to=notification_target, content=content)
    db.session.add(reply_obj)
    if notification_target and notification_target.author_id != current_user.id:
        create_notification(notification_target.author, "course_reply", "有人回复了你的课程评价回复", review_obj.course.name, "course", review_obj.course_id)
    elif review_obj.user_id != current_user.id:
        create_notification(review_obj.author, "course_reply", "有人回复了你的课程评价", review_obj.course.name, "course", review_obj.course_id)
    db.session.commit()
    return api_response(serialize_course_reply(reply_obj), "回复已发布。", 201)


@bp.post("/reviews/<int:review_id>/like")
@api_login_required
def like_review(review_id: int):
    review_obj = CourseReview.query.filter_by(id=review_id, is_deleted=False).first()
    if not review_obj:
        return api_error("课程评价不存在。", 404, "NOT_FOUND")
    existing = CourseReviewLike.query.filter_by(review_id=review_obj.id, user_id=current_user.id).first()
    if existing:
        db.session.delete(existing)
        message = "已取消点赞。"
    else:
        db.session.add(CourseReviewLike(review=review_obj, user=current_user))
        if review_obj.user_id != current_user.id:
            create_notification(review_obj.author, "course_like", "你的课程评价收到了点赞", review_obj.course.name, "course", review_obj.course_id)
        message = "已点赞。"
    db.session.commit()
    return api_response({"likeCount": review_obj.like_count, "liked": review_obj.liked_by(current_user)}, message)


@bp.delete("/reviews/<int:review_id>")
@api_login_required
def delete_review(review_id: int):
    review_obj = CourseReview.query.filter_by(id=review_id, is_deleted=False).first()
    if not review_obj:
        return api_error("课程评价不存在。", 404, "NOT_FOUND")
    if review_obj.user_id != current_user.id and not current_user.is_admin:
        return api_error("你不能删除这条课程评价。", 403, "FORBIDDEN")
    review_obj.is_deleted = True
    db.session.commit()
    return api_response(None, "课程评价已删除。")


@bp.post("/replies/<int:reply_id>/like")
@api_login_required
def like_reply(reply_id: int):
    reply_obj = CourseReviewReply.query.filter_by(id=reply_id, is_deleted=False).first()
    if not reply_obj:
        return api_error("评价回复不存在。", 404, "NOT_FOUND")
    existing = CourseReviewReplyLike.query.filter_by(reply_id=reply_obj.id, user_id=current_user.id).first()
    if existing:
        db.session.delete(existing)
        message = "已取消点赞。"
    else:
        db.session.add(CourseReviewReplyLike(reply=reply_obj, user=current_user))
        if reply_obj.author_id != current_user.id:
            create_notification(reply_obj.author, "course_reply_like", "你的课程评价回复收到了点赞", reply_obj.review.course.name, "course", reply_obj.review.course_id)
        message = "已点赞。"
    db.session.commit()
    return api_response({"likeCount": reply_obj.like_count, "liked": reply_obj.liked_by(current_user)}, message)


@bp.delete("/replies/<int:reply_id>")
@api_login_required
def delete_reply(reply_id: int):
    reply_obj = CourseReviewReply.query.filter_by(id=reply_id, is_deleted=False).first()
    if not reply_obj:
        return api_error("评价回复不存在。", 404, "NOT_FOUND")
    if reply_obj.author_id != current_user.id and not current_user.is_admin:
        return api_error("你不能删除这条回复。", 403, "FORBIDDEN")
    reply_obj.is_deleted = True
    db.session.commit()
    return api_response(None, "回复已删除。")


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

    if target_type == "review":
        target = CourseReview.query.filter_by(id=target_id, is_deleted=False).first()
        if not target:
            return api_error("课程评价不存在。", 404, "NOT_FOUND")
        if target.user_id == current_user.id:
            return api_error("不能举报自己的课程评价。", 400, "SELF_REPORT")
        report_type = "course_review"
        reported_user_id = target.user_id
    elif target_type == "reply":
        target = CourseReviewReply.query.filter_by(id=target_id, is_deleted=False).first()
        if not target:
            return api_error("评价回复不存在。", 404, "NOT_FOUND")
        if target.author_id == current_user.id:
            return api_error("不能举报自己的评价回复。", 400, "SELF_REPORT")
        report_type = "course_review_reply"
        reported_user_id = target.author_id
    else:
        return api_error("暂不支持该举报对象。", 400, "UNSUPPORTED_TARGET")

    db.session.add(
        Report(
            reporter=current_user,
            reported_user_id=reported_user_id,
            target_type=report_type,
            target_id=target_id,
            reason=report_reason_label(reason),
            description=description,
        )
    )
    db.session.commit()
    return api_response(None, "举报已提交。", 201)
