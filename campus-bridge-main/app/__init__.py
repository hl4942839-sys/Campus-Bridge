from datetime import UTC, datetime

from flask import Flask, jsonify, request
from config import Config
from sqlalchemy import inspect, text
from werkzeug.exceptions import RequestEntityTooLarge

from .extensions import db, login_manager
from .models import User
from .services.emoji_service import render_rich_text


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)

    db.init_app(app)
    login_manager.init_app(app)
    login_manager.login_view = "api_auth.login"
    login_manager.login_message = "请先登录后再访问该页面。"
    login_manager.login_message_category = "warning"

    register_blueprints(app)
    register_filters(app)
    ensure_compat_schema(app)

    @app.before_request
    def handle_api_preflight():
        if request.method == "OPTIONS" and request.path.startswith("/api/"):
            return "", 204

    @app.after_request
    def set_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        if request.path.startswith("/api/"):
            origin = request.headers.get("Origin")
            allowed_origins = app.config.get(
                "CORS_ORIGINS",
                {"http://localhost:4200", "http://127.0.0.1:4200"},
            )
            if origin in allowed_origins:
                response.headers["Access-Control-Allow-Origin"] = origin
                response.headers["Vary"] = "Origin"
            response.headers["Access-Control-Allow-Credentials"] = "true"
            response.headers["Access-Control-Allow-Headers"] = "Content-Type, X-Requested-With"
            response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
        return response

    @app.route("/")
    def index():
        return jsonify(
            {
                "data": {
                    "name": "Campus Bridge API",
                    "apiBase": "/api",
                    "frontend": "Run Angular SPA from ./frontend.",
                },
                "message": "Flask now serves RESTful JSON APIs.",
                "error": None,
            }
        )

    @login_manager.unauthorized_handler
    def unauthorized():
        return jsonify({"data": None, "message": "请先登录后再访问。", "error": {"code": "UNAUTHORIZED"}}), 401

    @app.errorhandler(404)
    def not_found(error):
        if request.path.startswith("/api/"):
            return jsonify({"data": None, "message": "接口资源不存在。", "error": {"code": "NOT_FOUND"}}), 404
        return error.get_response()

    @app.errorhandler(500)
    def internal_server_error(error):
        if request.path.startswith("/api/"):
            db.session.rollback()
            app.logger.error("Unhandled API error", exc_info=getattr(error, "original_exception", error))
            return jsonify(
                {
                    "data": None,
                    "message": "服务器暂时无法处理请求，请稍后再试。",
                    "error": {"code": "INTERNAL_SERVER_ERROR"},
                }
            ), 500
        return error.get_response()

    @app.errorhandler(RequestEntityTooLarge)
    def request_entity_too_large(error):
        if request.path.startswith("/api/"):
            return jsonify({"data": None, "message": "上传内容过大，请压缩图片后重试。", "error": {"code": "UPLOAD_TOO_LARGE"}}), 413
        return error.get_response()

    return app


@login_manager.user_loader
def load_user(user_id):
    return db.session.get(User, int(user_id))


def register_blueprints(app: Flask) -> None:
    from .api import api_bp

    app.register_blueprint(api_bp)


def register_filters(app: Flask) -> None:
    @app.template_filter("dt")
    def format_datetime(value):
        if not value:
            return ""
        return value.strftime("%Y-%m-%d %H:%M")

    @app.template_filter("date_only")
    def format_date(value):
        if not value:
            return ""
        return value.strftime("%Y-%m-%d")

    @app.template_filter("time_ago")
    def time_ago(value):
        if not value:
            return ""
        seconds = int((datetime.now(UTC).replace(tzinfo=None) - value).total_seconds())
        if seconds < 60:
            return "刚刚"
        if seconds < 3600:
            return f"{seconds // 60} 分钟前"
        if seconds < 86400:
            return f"{seconds // 3600} 小时前"
        return f"{seconds // 86400} 天前"

    @app.template_filter("score_text")
    def score_text(score):
        if not score:
            return "暂无评分"
        return f"{score:g} 分 / {score / 2:g} 星"

    @app.template_filter("rich_text")
    def rich_text(value):
        return render_rich_text(value)


def ensure_compat_schema(app: Flask) -> None:
    with app.app_context():
        engine = db.engine
        if engine.dialect.name != "sqlite":
            return
        if inspect(engine).has_table("personal_activity_comment"):
            columns = {row[1] for row in db.session.execute(text("PRAGMA table_info(personal_activity_comment)"))}
            if "reply_to_id" not in columns:
                db.session.execute(text("ALTER TABLE personal_activity_comment ADD COLUMN reply_to_id INTEGER"))
                db.session.commit()

        if inspect(engine).has_table("course"):
            course_columns = {row[1] for row in db.session.execute(text("PRAGMA table_info(course)"))}
            changed = False
            if "image_path" not in course_columns:
                db.session.execute(text("ALTER TABLE course ADD COLUMN image_path VARCHAR(500) DEFAULT ''"))
                changed = True
            if "image_source" not in course_columns:
                db.session.execute(text("ALTER TABLE course ADD COLUMN image_source VARCHAR(500) DEFAULT ''"))
                changed = True
            if "is_deleted" not in course_columns:
                db.session.execute(text("ALTER TABLE course ADD COLUMN is_deleted BOOLEAN DEFAULT 0 NOT NULL"))
                changed = True
            if changed:
                db.session.commit()
