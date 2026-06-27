from __future__ import annotations

from flask import Blueprint, request
from flask_login import current_user
from sqlalchemy import or_

from ..models import Course, PersonalActivity, Post, PostCategory, User
from .profiles import _can_view_activity
from .serializers import serialize_activity, serialize_course, serialize_post, serialize_user
from .utils import api_login_required, api_response


bp = Blueprint("api_search", __name__)


@bp.get("")
@api_login_required
def index():
    q = request.args.get("q", "").strip()
    limit = min(max(request.args.get("limit", 6, type=int), 1), 12)
    if not q:
        return api_response({"q": "", "posts": [], "courses": [], "users": [], "activities": [], "total": 0})

    like = f"%{q}%"
    posts = (
        Post.query.filter(Post.is_deleted.is_(False))
        .join(PostCategory)
        .join(User, User.id == Post.author_id)
        .filter(or_(Post.title.ilike(like), Post.content.ilike(like), PostCategory.name.ilike(like), User.nickname.ilike(like)))
        .order_by(Post.created_at.desc())
        .limit(limit)
        .all()
    )
    courses = (
        Course.query.filter(Course.is_deleted.is_(False))
        .filter(or_(Course.name.ilike(like), Course.teacher.ilike(like), Course.department.ilike(like), Course.semester.ilike(like)))
        .order_by(Course.created_at.desc())
        .limit(limit)
        .all()
    )
    users = (
        User.query.filter(User.account_active.is_(True))
        .filter(or_(User.nickname.ilike(like), User.username.ilike(like), User.bio.ilike(like)))
        .order_by(User.experience.desc(), User.created_at.desc())
        .limit(limit)
        .all()
    )
    activity_candidates = (
        PersonalActivity.query.filter(PersonalActivity.is_deleted.is_(False), PersonalActivity.content.ilike(like))
        .order_by(PersonalActivity.created_at.desc())
        .limit(limit * 3)
        .all()
    )
    activities = [activity for activity in activity_candidates if _can_view_activity(activity, current_user)][:limit]
    total = len(posts) + len(courses) + len(users) + len(activities)
    return api_response(
        {
            "q": q,
            "posts": [serialize_post(post) for post in posts],
            "courses": [serialize_course(course, include_reviews=True) for course in courses],
            "users": [serialize_user(user) for user in users],
            "activities": [serialize_activity(activity) for activity in activities],
            "total": total,
        }
    )
