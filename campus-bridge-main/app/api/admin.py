from __future__ import annotations

from collections import Counter, defaultdict
from datetime import UTC, datetime, timedelta
from io import BytesIO
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from flask import Blueprint, request, send_file
from flask_login import current_user
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import func, or_

from ..extensions import db
from ..models import (
    AdminLog,
    ChatMessage,
    Course,
    CourseReview,
    CourseReviewLike,
    CourseReviewReply,
    CourseReviewReplyLike,
    ExperienceLog,
    Friendship,
    Notification,
    PersonalActivity,
    PersonalActivityComment,
    PersonalActivityLike,
    Post,
    PostCategory,
    PostComment,
    PostCommentLike,
    PostLike,
    Punishment,
    Report,
    User,
    punishment_end_for,
)
from ..services.experience_service import add_experience
from ..services.notification_service import create_notification
from .serializers import serialize_report, serialize_user
from .utils import api_admin_required, api_error, api_response, int_or_none, json_payload, paginate_query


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
REPORT_STATUS_LABELS = {
    "pending": "待处理",
    "resolved": "已处理",
    "rejected": "已驳回",
    "content_deleted": "已删内容",
    "punished": "已处罚",
}
EXPORT_DATASETS = {
    "overview": ("运营总览", "核心指标与数据总数"),
    "users": ("用户记录", "用户账号、昵称、角色、经验和账号状态"),
    "courses": ("课程记录", "课程名称、老师、院系、评分和展示状态"),
    "posts": ("帖子记录", "帖子标题、作者、分类、点赞和评论数据"),
    "comments": ("评论记录", "论坛评论内容、作者、关联帖子和删除状态"),
    "reviews": ("课程评价", "课程评分、评价内容、点赞和回复数量"),
    "activities": ("个人动态", "动态文字、图片数、互动数和可见性"),
    "reports": ("举报记录", "举报对象、原因、状态和处理信息"),
    "punishments": ("处罚记录", "处罚用户、管理员、类型、原因和生效状态"),
    "messages": ("聊天记录", "好友聊天的发送方、接收方、消息类型和阅读状态"),
}
_PDF_FONT_NAME = ""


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
    risk = "normal"
    if report.reason in {"涉嫌诈骗", "泄露隐私"} or report.target_type in {"user", "chat_user"}:
        risk = "high"
    elif report.reason in {"辱骂攻击", "不当内容"}:
        risk = "medium"
    age_hours = max(0, int((datetime.now(UTC).replace(tzinfo=None) - report.created_at).total_seconds() // 3600))
    data["riskLevel"] = risk
    data["slaHours"] = age_hours
    data["slaState"] = "overdue" if report.status == "pending" and age_hours >= 24 else "watch" if report.status == "pending" and age_hours >= 12 else "ok"
    return data


def _today_start() -> datetime:
    now = datetime.now(UTC).replace(tzinfo=None)
    return datetime(now.year, now.month, now.day)


def _date_key(value: datetime | None) -> str:
    return value.strftime("%Y-%m-%d") if value else ""


def _date_range(days: int) -> list[datetime]:
    today = _today_start()
    return [today - timedelta(days=offset) for offset in range(days - 1, -1, -1)]


def _count_by_day(model, column, days: int, filters: list[Any] | None = None) -> dict[str, int]:
    start = _date_range(days)[0]
    query = db.session.query(column).filter(column >= start)
    for item in filters or []:
        query = query.filter(item)
    counter: Counter[str] = Counter()
    for (value,) in query.all():
        counter[_date_key(value)] += 1
    return dict(counter)


def _safe_int(value: int | None) -> int:
    return int(value or 0)


def _safe_float(value: float | None, digits: int = 1) -> float:
    return round(float(value or 0), digits)


def _course_metric_rows() -> list[dict[str, Any]]:
    rows = (
        db.session.query(
            Course,
            func.count(CourseReview.id).label("review_count"),
            func.avg(CourseReview.score).label("average_score"),
        )
        .outerjoin(CourseReview, (CourseReview.course_id == Course.id) & (CourseReview.is_deleted.is_(False)))
        .group_by(Course.id)
        .all()
    )
    return [
        {
            "id": course.id,
            "name": course.name,
            "teacher": course.teacher,
            "department": course.department or "未填写院系",
            "semester": course.semester or "",
            "reviewCount": _safe_int(review_count),
            "averageScore": _safe_float(average_score),
            "isDeleted": bool(course.is_deleted),
            "createdAt": _date_key(course.created_at),
        }
        for course, review_count, average_score in rows
    ]


def _analytics_payload() -> dict[str, Any]:
    now = datetime.now(UTC).replace(tzinfo=None)
    start_today = _today_start()
    start_active = now - timedelta(days=30)
    dates_14 = _date_range(14)
    dates_30 = _date_range(30)

    post_days = _count_by_day(Post, Post.created_at, 14, [Post.is_deleted.is_(False)])
    comment_days = _count_by_day(PostComment, PostComment.created_at, 14, [PostComment.is_deleted.is_(False)])
    review_days = _count_by_day(CourseReview, CourseReview.created_at, 14, [CourseReview.is_deleted.is_(False)])
    activity_days = _count_by_day(PersonalActivity, PersonalActivity.created_at, 14, [PersonalActivity.is_deleted.is_(False)])
    message_days = _count_by_day(ChatMessage, ChatMessage.created_at, 14)
    user_days = _count_by_day(User, User.created_at, 30)

    content_trend = [
        {
            "date": _date_key(day),
            "posts": post_days.get(_date_key(day), 0),
            "comments": comment_days.get(_date_key(day), 0),
            "reviews": review_days.get(_date_key(day), 0),
            "activities": activity_days.get(_date_key(day), 0),
            "messages": message_days.get(_date_key(day), 0),
        }
        for day in dates_14
    ]
    user_growth = [{"date": _date_key(day), "users": user_days.get(_date_key(day), 0)} for day in dates_30]

    report_status_counts = Counter(dict(db.session.query(Report.status, func.count(Report.id)).group_by(Report.status).all()))
    report_status = [
        {"status": status, "label": label, "value": report_status_counts.get(status, 0)}
        for status, label in REPORT_STATUS_LABELS.items()
    ]

    category_posts = [
        {"name": name or "未分类", "value": _safe_int(count)}
        for name, count in (
            db.session.query(PostCategory.name, func.count(Post.id))
            .outerjoin(Post, (Post.category_id == PostCategory.id) & (Post.is_deleted.is_(False)))
            .group_by(PostCategory.id, PostCategory.name)
            .order_by(func.count(Post.id).desc())
            .all()
        )
    ]

    course_rows = _course_metric_rows()
    department_map: dict[str, dict[str, Any]] = defaultdict(lambda: {"department": "", "courses": 0, "reviews": 0, "scoreSum": 0.0, "scoredCourses": 0})
    for row in course_rows:
        dept = row["department"] or "未填写院系"
        item = department_map[dept]
        item["department"] = dept
        item["courses"] += 1
        item["reviews"] += row["reviewCount"]
        if row["averageScore"]:
            item["scoreSum"] += row["averageScore"]
            item["scoredCourses"] += 1
    course_departments = [
        {
            "department": item["department"],
            "courses": item["courses"],
            "reviews": item["reviews"],
            "averageScore": _safe_float(item["scoreSum"] / item["scoredCourses"] if item["scoredCourses"] else 0),
        }
        for item in sorted(department_map.values(), key=lambda value: (value["reviews"], value["courses"]), reverse=True)[:8]
    ]

    top_courses = sorted(course_rows, key=lambda value: (value["reviewCount"], value["averageScore"]), reverse=True)[:8]
    interaction_mix = [
        {"name": "帖子点赞", "value": PostLike.query.count()},
        {"name": "评论点赞", "value": PostCommentLike.query.count()},
        {"name": "课程评价点赞", "value": CourseReviewLike.query.count()},
        {"name": "课程回复点赞", "value": CourseReviewReplyLike.query.count()},
        {"name": "动态点赞", "value": PersonalActivityLike.query.count()},
        {"name": "好友关系", "value": Friendship.query.filter_by(is_deleted=False).count()},
    ]

    export_summaries = [
        {"key": key, "name": name, "description": description, "records": _export_record_count(key)}
        for key, (name, description) in EXPORT_DATASETS.items()
    ]

    kpis = {
        "totalUsers": User.query.count(),
        "activeUsers": User.query.filter(User.created_at >= start_active, User.account_active.is_(True)).count(),
        "todayUsers": User.query.filter(User.created_at >= start_today).count(),
        "posts": Post.query.filter_by(is_deleted=False).count(),
        "todayPosts": Post.query.filter(Post.created_at >= start_today, Post.is_deleted.is_(False)).count(),
        "comments": PostComment.query.filter_by(is_deleted=False).count(),
        "courses": Course.query.filter_by(is_deleted=False).count(),
        "reviews": CourseReview.query.filter_by(is_deleted=False).count(),
        "activities": PersonalActivity.query.filter_by(is_deleted=False).count(),
        "messages": ChatMessage.query.count(),
        "pendingReports": Report.query.filter_by(status="pending").count(),
        "activePunishments": Punishment.query.filter(Punishment.is_active.is_(True), Punishment.ends_at >= now).count(),
        "notifications": Notification.query.count(),
        "experienceLogs": ExperienceLog.query.count(),
    }

    return {
        "generatedAt": now.isoformat(),
        "kpis": kpis,
        "contentTrend": content_trend,
        "userGrowth": user_growth,
        "reportStatus": report_status,
        "categoryPosts": category_posts,
        "courseDepartments": course_departments,
        "topCourses": top_courses,
        "interactionMix": interaction_mix,
        "exports": export_summaries,
    }


def _excel_safe(value: Any) -> Any:
    if value is None:
        return ""
    if isinstance(value, datetime):
        return value.strftime("%Y-%m-%d %H:%M:%S")
    if isinstance(value, bool):
        return "是" if value else "否"
    if isinstance(value, (int, float)):
        return value
    text = str(value).replace("\r", " ").replace("\n", " ").strip()
    if text[:1] in {"=", "+", "-", "@"}:
        return "'" + text
    return text


def _export_record_count(dataset: str) -> int:
    counters = {
        "overview": lambda: 10,
        "users": lambda: User.query.count(),
        "courses": lambda: Course.query.count(),
        "posts": lambda: Post.query.count(),
        "comments": lambda: PostComment.query.count(),
        "reviews": lambda: CourseReview.query.count(),
        "activities": lambda: PersonalActivity.query.count(),
        "reports": lambda: Report.query.count(),
        "punishments": lambda: Punishment.query.count(),
        "messages": lambda: ChatMessage.query.count(),
    }
    return counters[dataset]()


def _truncate(value: Any, limit: int = 120) -> str:
    text = str(_excel_safe(value))
    return text if len(text) <= limit else text[: limit - 1] + "…"


def _export_rows(dataset: str) -> list[dict[str, Any]]:
    if dataset == "overview":
        now = datetime.now(UTC).replace(tzinfo=None)
        start_30 = now - timedelta(days=30)
        return [
            {"指标": "用户总数", "数值": User.query.count()},
            {"指标": "近30日新增用户", "数值": User.query.filter(User.created_at >= start_30).count()},
            {"指标": "正常帖子", "数值": Post.query.filter_by(is_deleted=False).count()},
            {"指标": "正常评论", "数值": PostComment.query.filter_by(is_deleted=False).count()},
            {"指标": "课程数量", "数值": Course.query.filter_by(is_deleted=False).count()},
            {"指标": "课程评价", "数值": CourseReview.query.filter_by(is_deleted=False).count()},
            {"指标": "个人动态", "数值": PersonalActivity.query.filter_by(is_deleted=False).count()},
            {"指标": "聊天消息", "数值": ChatMessage.query.count()},
            {"指标": "待处理举报", "数值": Report.query.filter_by(status="pending").count()},
            {"指标": "处罚中用户", "数值": Punishment.query.filter(Punishment.is_active.is_(True), Punishment.ends_at >= now).count()},
        ]
    if dataset == "users":
        return [
            {
                "ID": user.id,
                "用户名": user.username,
                "昵称": user.nickname,
                "角色": user.role,
                "经验值": user.experience,
                "账号启用": user.account_active,
                "注销待审": user.deactivation_requested,
                "注册时间": user.created_at,
            }
            for user in User.query.order_by(User.created_at.desc()).all()
        ]
    if dataset == "courses":
        return [
            {
                "ID": row["id"],
                "课程名称": row["name"],
                "任课老师": row["teacher"],
                "院系": row["department"],
                "学期": row["semester"],
                "平均分": row["averageScore"],
                "评价数": row["reviewCount"],
                "已删除": row["isDeleted"],
                "创建时间": row["createdAt"],
            }
            for row in _course_metric_rows()
        ]
    if dataset == "posts":
        return [
            {
                "ID": post.id,
                "标题": post.title,
                "作者": post.author.nickname if post.author else "",
                "分类": post.category.name if post.category else "",
                "点赞数": post.like_count,
                "评论数": post.comment_count,
                "已删除": post.is_deleted,
                "发布时间": post.created_at,
            }
            for post in Post.query.order_by(Post.created_at.desc()).all()
        ]
    if dataset == "comments":
        return [
            {
                "ID": comment.id,
                "评论内容": comment.content,
                "作者": comment.author.nickname if comment.author else "",
                "关联帖子": comment.post.title if comment.post else "",
                "已删除": comment.is_deleted,
                "发布时间": comment.created_at,
            }
            for comment in PostComment.query.order_by(PostComment.created_at.desc()).all()
        ]
    if dataset == "reviews":
        return [
            {
                "ID": review.id,
                "课程": review.course.name if review.course else "",
                "作者": review.author.nickname if review.author else "",
                "评分": review.score,
                "评价内容": review.content,
                "点赞数": review.like_count,
                "回复数": review.replies.filter_by(is_deleted=False).count(),
                "已删除": review.is_deleted,
                "发布时间": review.created_at,
            }
            for review in CourseReview.query.order_by(CourseReview.created_at.desc()).all()
        ]
    if dataset == "activities":
        return [
            {
                "ID": activity.id,
                "作者": activity.author.nickname if activity.author else "",
                "内容": activity.content,
                "可见性": activity.visibility,
                "图片数": activity.images.count(),
                "点赞数": activity.like_count,
                "评论数": activity.comment_count,
                "已删除": activity.is_deleted,
                "发布时间": activity.created_at,
            }
            for activity in PersonalActivity.query.order_by(PersonalActivity.created_at.desc()).all()
        ]
    if dataset == "reports":
        return [
            {
                "ID": report.id,
                "举报人": report.reporter.nickname if report.reporter else "",
                "被举报人": report.reported_user.nickname if report.reported_user else "",
                "对象类型": report.target_type,
                "对象摘要": _target_summary(report),
                "原因": report.reason,
                "说明": report.description,
                "状态": REPORT_STATUS_LABELS.get(report.status, report.status),
                "处理备注": report.admin_note,
                "举报时间": report.created_at,
                "处理时间": report.handled_at,
            }
            for report in Report.query.order_by(Report.created_at.desc()).all()
        ]
    if dataset == "punishments":
        return [
            {
                "ID": row.id,
                "用户": row.user.nickname if row.user else "",
                "管理员": row.admin.nickname if row.admin else "",
                "类型": row.type,
                "原因": row.reason,
                "开始时间": row.starts_at,
                "结束时间": row.ends_at,
                "当前生效": row.is_current,
            }
            for row in Punishment.query.order_by(Punishment.created_at.desc()).all()
        ]
    if dataset == "messages":
        return [
            {
                "ID": message.id,
                "发送方": message.sender.nickname if message.sender else "",
                "接收方": message.receiver.nickname if message.receiver else "",
                "类型": message.message_type,
                "内容": message.content,
                "含附件": bool(message.image_path),
                "已读": message.is_read,
                "发送时间": message.created_at,
            }
            for message in ChatMessage.query.order_by(ChatMessage.created_at.desc()).all()
        ]
    raise KeyError(dataset)


def _build_workbook(dataset: str, rows: list[dict[str, Any]]) -> BytesIO:
    title = EXPORT_DATASETS[dataset][0]
    wb = Workbook()
    ws = wb.active
    ws.title = title[:31]
    columns = list(rows[0].keys()) if rows else ["提示"]
    if not rows:
        rows = [{"提示": "当前数据集暂无记录"}]

    ws.append(columns)
    header_fill = PatternFill("solid", fgColor="123C45")
    header_font = Font(color="FFFFFF", bold=True)
    for cell in ws[1]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center", vertical="center")

    for row in rows:
        ws.append([_excel_safe(row.get(column)) for column in columns])

    ws.freeze_panes = "A2"
    for col_index, column in enumerate(columns, start=1):
        max_len = max(len(str(_excel_safe(row.get(column)))) for row in rows + [{column: column}])
        ws.column_dimensions[get_column_letter(col_index)].width = min(max(max_len + 2, 12), 38)
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(vertical="top", wrap_text=True)

    stream = BytesIO()
    wb.save(stream)
    stream.seek(0)
    return stream


def _register_pdf_font() -> str:
    global _PDF_FONT_NAME
    if _PDF_FONT_NAME:
        return _PDF_FONT_NAME
    candidates = [
        Path("C:/Windows/Fonts/Noto Sans SC (TrueType).otf"),
        Path("C:/Windows/Fonts/NotoSansSC-VF.ttf"),
        Path("C:/Windows/Fonts/msyh.ttc"),
        Path("C:/Windows/Fonts/simhei.ttf"),
        Path("C:/Windows/Fonts/simsun.ttc"),
    ]
    for path in candidates:
        if path.exists():
            try:
                pdfmetrics.registerFont(TTFont("CampusBridgeCJK", str(path)))
                _PDF_FONT_NAME = "CampusBridgeCJK"
                return _PDF_FONT_NAME
            except Exception:
                continue
    _PDF_FONT_NAME = "Helvetica"
    return _PDF_FONT_NAME


def _pdf_paragraph(value: Any, style: ParagraphStyle) -> Paragraph:
    return Paragraph(escape(_truncate(value, 90)), style)


def _build_pdf(dataset: str, rows: list[dict[str, Any]]) -> BytesIO:
    title, description = EXPORT_DATASETS[dataset]
    font_name = _register_pdf_font()
    stream = BytesIO()
    document = SimpleDocTemplate(
        stream,
        pagesize=landscape(A4),
        rightMargin=12 * mm,
        leftMargin=12 * mm,
        topMargin=12 * mm,
        bottomMargin=12 * mm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("AdminExportTitle", parent=styles["Title"], fontName=font_name, fontSize=16, leading=22, alignment=TA_CENTER)
    small_style = ParagraphStyle("AdminExportSmall", parent=styles["BodyText"], fontName=font_name, fontSize=7.4, leading=10)
    meta_style = ParagraphStyle("AdminExportMeta", parent=styles["BodyText"], fontName=font_name, fontSize=9, leading=13, textColor=colors.HexColor("#526368"))
    columns = list(rows[0].keys()) if rows else ["提示"]
    if not rows:
        rows = [{"提示": "当前数据集暂无记录"}]

    max_columns = 8
    visible_columns = columns[:max_columns]
    table_data = [[_pdf_paragraph(column, small_style) for column in visible_columns]]
    for row in rows[:500]:
        table_data.append([_pdf_paragraph(row.get(column, ""), small_style) for column in visible_columns])

    table_width = landscape(A4)[0] - 24 * mm
    column_width = table_width / max(len(visible_columns), 1)
    table = Table(table_data, repeatRows=1, colWidths=[column_width] * len(visible_columns))
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#123C45")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, -1), font_name),
                ("FONTSIZE", (0, 0), (-1, -1), 7.4),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#D6E2E0")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F5FAF8")]),
                ("LEFTPADDING", (0, 0), (-1, -1), 4),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    generated_at = datetime.now(UTC).replace(tzinfo=None).strftime("%Y-%m-%d %H:%M:%S")
    story = [
        Paragraph(f"Campus Bridge - {title}", title_style),
        Paragraph(f"{description}；导出时间：{generated_at}；记录数：{len(rows)}。", meta_style),
        Spacer(1, 8),
        table,
    ]
    if len(columns) > max_columns:
        story.extend([Spacer(1, 8), Paragraph(f"PDF 为便于阅读仅展示前 {max_columns} 个字段，完整字段请导出 Excel。", meta_style)])
    if len(rows) > 500:
        story.extend([Spacer(1, 8), Paragraph("PDF 最多展示前 500 条记录，完整记录请导出 Excel。", meta_style)])
    document.build(story)
    stream.seek(0)
    return stream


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


@bp.get("/analytics")
@api_admin_required
def analytics():
    return api_response(_analytics_payload())


@bp.get("/exports/<dataset>.<file_format>")
@api_admin_required
def export_dataset(dataset: str, file_format: str):
    dataset = dataset.strip().lower()
    file_format = file_format.strip().lower()
    if dataset not in EXPORT_DATASETS:
        return api_error("不支持导出该数据集。", 404, "EXPORT_DATASET_NOT_FOUND")
    if file_format not in {"xlsx", "pdf"}:
        return api_error("导出格式仅支持 Excel 或 PDF。", 400, "EXPORT_FORMAT_UNSUPPORTED")

    rows = _export_rows(dataset)
    title = EXPORT_DATASETS[dataset][0]
    stamp = datetime.now(UTC).replace(tzinfo=None).strftime("%Y%m%d_%H%M%S")
    if file_format == "xlsx":
        stream = _build_workbook(dataset, rows)
        return send_file(
            stream,
            as_attachment=True,
            download_name=f"CampusBridge_{title}_{stamp}.xlsx",
            mimetype="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )

    stream = _build_pdf(dataset, rows)
    return send_file(
        stream,
        as_attachment=True,
        download_name=f"CampusBridge_{title}_{stamp}.pdf",
        mimetype="application/pdf",
    )


@bp.get("/reports")
@api_admin_required
def reports():
    status = request.args.get("status", "pending")
    target_type = request.args.get("targetType", "").strip()
    reporter = request.args.get("reporter", "").strip()
    query = Report.query
    if status != "all":
        query = query.filter_by(status=status)
    if target_type and target_type != "all":
        query = query.filter_by(target_type=target_type)
    if reporter:
        like = f"%{reporter}%"
        query = query.join(User, Report.reporter_id == User.id).filter(or_(User.username.ilike(like), User.nickname.ilike(like)))
    rows, pagination = paginate_query(query.order_by(Report.created_at.desc()))
    return api_response(
        {
            "reports": [_serialize_report_with_summary(report) for report in rows],
            "status": status,
            "targetType": target_type or "all",
            "reporter": reporter,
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
    role = request.args.get("role", "").strip()
    status = request.args.get("status", "").strip()
    query = User.query
    if q:
        like = f"%{q}%"
        query = query.filter(or_(User.username.ilike(like), User.nickname.ilike(like)))
    if role and role != "all":
        query = query.filter(User.role == role)
    if status == "active":
        query = query.filter(User.account_active.is_(True))
    elif status == "inactive":
        query = query.filter(User.account_active.is_(False))
    elif status == "punished":
        query = query.filter(Punishment.query.filter(Punishment.user_id == User.id, Punishment.is_active.is_(True), Punishment.ends_at >= datetime.now(UTC).replace(tzinfo=None)).exists())
    elif status == "deactivation":
        query = query.filter(User.deactivation_requested.is_(True), User.account_active.is_(True))
    users_list, pagination = paginate_query(query.order_by(User.created_at.desc()))
    deactivation_requests = User.query.filter_by(deactivation_requested=True, account_active=True).order_by(User.deactivation_requested_at.asc()).all()
    return api_response(
        {
            "users": [serialize_user(user, include_private=True) | {"hasActivePunishment": user.has_active_punishment()} for user in users_list],
            "q": q,
            "role": role or "all",
            "status": status or "all",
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
    category_id = int_or_none(request.args.get("categoryId") or request.args.get("category_id"))
    status = request.args.get("status", "").strip()
    query = Post.query
    if q:
        like = f"%{q}%"
        query = query.filter(or_(Post.title.ilike(like), Post.content.ilike(like)))
    if category_id:
        query = query.filter(Post.category_id == category_id)
    if status == "deleted":
        query = query.filter(Post.is_deleted.is_(True))
    elif status == "active":
        query = query.filter(Post.is_deleted.is_(False))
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
                    "status": post.status,
                    "isPinned": post.is_pinned,
                    "isFeatured": post.is_featured,
                    "isDeleted": post.is_deleted,
                }
                for post in rows
            ],
            "q": q,
            "categoryId": category_id,
            "status": status or "all",
            "pagination": pagination,
        }
    )


@bp.post("/posts/<int:post_id>/moderation")
@api_admin_required
def moderate_post(post_id: int):
    post = Post.query.get(post_id)
    if not post:
        return api_error("帖子不存在。", 404, "NOT_FOUND")
    payload = json_payload()
    changed: list[str] = []
    if "isPinned" in payload or "is_pinned" in payload:
        post.is_pinned = bool(payload.get("isPinned", payload.get("is_pinned")))
        changed.append("置顶" if post.is_pinned else "取消置顶")
    if "isFeatured" in payload or "is_featured" in payload:
        post.is_featured = bool(payload.get("isFeatured", payload.get("is_featured")))
        changed.append("设为精华" if post.is_featured else "取消精华")
    status = str(payload.get("status", post.status or "open")).strip()
    if status not in {"open", "solved"}:
        return api_error("帖子状态不正确。", 400, "VALIDATION_ERROR")
    if status != post.status:
        post.status = status
        changed.append("状态更新")
    if not changed:
        return api_error("没有可更新的审核字段。", 400, "VALIDATION_ERROR")
    _log("moderate_post", "post", post.id, "、".join(changed))
    db.session.commit()
    return api_response(
        {
            "id": post.id,
            "isPinned": post.is_pinned,
            "isFeatured": post.is_featured,
            "status": post.status,
        },
        "帖子审核状态已更新。",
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
    status = request.args.get("status", "").strip()
    query = PostComment.query
    if q:
        query = query.filter(PostComment.content.ilike(f"%{q}%"))
    if status == "deleted":
        query = query.filter(PostComment.is_deleted.is_(True))
    elif status == "active":
        query = query.filter(PostComment.is_deleted.is_(False))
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
            "status": status or "all",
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
    q = request.args.get("q", "").strip()
    type_filter = request.args.get("type", "").strip()
    status = request.args.get("status", "").strip()
    query = Punishment.query
    if q:
        like = f"%{q}%"
        query = query.join(User, Punishment.user_id == User.id).filter(or_(User.username.ilike(like), User.nickname.ilike(like), Punishment.reason.ilike(like)))
    if type_filter and type_filter != "all":
        query = query.filter(Punishment.type == type_filter)
    if status == "active":
        query = query.filter(Punishment.is_active.is_(True), Punishment.ends_at >= datetime.now(UTC).replace(tzinfo=None))
    elif status == "ended":
        query = query.filter(or_(Punishment.is_active.is_(False), Punishment.ends_at < datetime.now(UTC).replace(tzinfo=None)))
    rows, pagination = paginate_query(query.order_by(Punishment.created_at.desc()))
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
            "q": q,
            "type": type_filter or "all",
            "status": status or "all",
            "pagination": pagination,
        }
    )
