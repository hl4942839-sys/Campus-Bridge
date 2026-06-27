from __future__ import annotations

from math import ceil
from functools import wraps
from typing import Any, Callable

from flask import jsonify, request
from flask_login import current_user

from ..services.content_moderation_service import MODERATION_BLOCK_MESSAGE, scan_text_fields


def api_response(data: Any = None, message: str = "OK", status: int = 200, error: Any = None):
    return jsonify({"data": data, "message": message, "error": error}), status


def api_error(message: str, status: int = 400, code: str = "BAD_REQUEST", details: Any = None):
    return api_response(None, message, status, {"code": code, "details": details})


def json_payload() -> dict[str, Any]:
    if request.is_json:
        return request.get_json(silent=True) or {}
    return request.form.to_dict()


def require_fields(payload: dict[str, Any], fields: list[str]) -> dict[str, str]:
    errors: dict[str, str] = {}
    for field in fields:
        if payload.get(field) is None or str(payload.get(field)).strip() == "":
            errors[field] = "该字段不能为空。"
    return errors


def validate_length(value: str | None, field: str, min_len: int = 0, max_len: int | None = None) -> dict[str, str]:
    value = value or ""
    if min_len and len(value) < min_len:
        return {field: f"长度不能少于 {min_len} 个字符。"}
    if max_len is not None and len(value) > max_len:
        return {field: f"长度不能超过 {max_len} 个字符。"}
    return {}


def api_login_required(view: Callable):
    @wraps(view)
    def wrapped(*args, **kwargs):
        if not current_user.is_authenticated:
            return api_error("请先登录后再访问。", 401, "UNAUTHORIZED")
        return view(*args, **kwargs)

    return wrapped


def api_admin_required(view: Callable):
    @wraps(view)
    @api_login_required
    def wrapped(*args, **kwargs):
        if not current_user.is_admin:
            return api_error("你没有访问管理后台的权限。", 403, "FORBIDDEN")
        return view(*args, **kwargs)

    return wrapped


def ensure_permission(check_result: tuple[bool, str]):
    ok, message = check_result
    if not ok:
        return api_error(message or "没有权限执行该操作。", 403, "FORBIDDEN")
    return None


def ensure_clean_content(fields: dict[str, str | None]):
    hits = scan_text_fields(fields)
    if not hits:
        return None
    return api_error(
        MODERATION_BLOCK_MESSAGE,
        400,
        "CONTENT_MODERATION_BLOCKED",
        {"fields": sorted({hit.field for hit in hits}), "categories": sorted({hit.category for hit in hits})},
    )


def int_or_none(value: Any) -> int | None:
    if value in (None, ""):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def bool_value(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    return str(value or "").lower() in {"1", "true", "yes", "on"}


def pagination_args(default_page_size: int = 20, max_page_size: int = 100) -> tuple[int, int]:
    page = int_or_none(request.args.get("page")) or 1
    page_size = int_or_none(request.args.get("pageSize") or request.args.get("page_size")) or default_page_size
    page = max(1, page)
    page_size = min(max(1, page_size), max_page_size)
    return page, page_size


def paginate_query(query, default_page_size: int = 20, max_page_size: int = 100):
    page, page_size = pagination_args(default_page_size, max_page_size)
    total = query.order_by(None).count()
    page_count = max(1, ceil(total / page_size))
    page = min(page, page_count)
    rows = query.limit(page_size).offset((page - 1) * page_size).all()
    return rows, {"page": page, "pageSize": page_size, "total": total, "pageCount": page_count}
