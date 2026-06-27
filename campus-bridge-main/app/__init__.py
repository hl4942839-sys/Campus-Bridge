from datetime import UTC, datetime
from hashlib import sha1

from pathlib import Path

from flask import Flask, abort, jsonify, request, send_from_directory
from flask_cors import CORS
from config import Config
from sqlalchemy import inspect, text
from werkzeug.exceptions import RequestEntityTooLarge

from .extensions import db, login_manager
from .models import User, football_badge_key_for
from .security import user_from_bearer_token
from .services.emoji_service import render_rich_text


def create_app(config_class=Config):
    app = Flask(__name__)
    app.config.from_object(config_class)
    frontend_dist = Path(__file__).resolve().parent.parent / "frontend" / "dist" / "frontend" / "browser"

    db.init_app(app)
    login_manager.init_app(app)
    login_manager.login_view = "api_auth.login"
    login_manager.login_message = "请先登录后再访问该页面。"
    login_manager.login_message_category = "warning"
    CORS(
        app,
        resources={r"/api/*": {"origins": list(app.config["CORS_ORIGINS"])}},
        supports_credentials=True,
        allow_headers=["Content-Type", "X-Requested-With", "Authorization"],
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    )

    register_blueprints(app)
    register_filters(app)
    ensure_compat_schema(app)

    @app.after_request
    def set_security_headers(response):
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        return response

    @app.route("/")
    def index():
        if (frontend_dist / "index.html").exists():
            return send_from_directory(frontend_dist, "index.html")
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

    @app.route("/<path:path>")
    def serve_frontend(path):
        if path.startswith("api/"):
            abort(404)
        if frontend_dist.exists():
            requested = frontend_dist / path
            if requested.is_file():
                return send_from_directory(frontend_dist, path)
            index_file = frontend_dist / "index.html"
            if index_file.exists():
                return send_from_directory(frontend_dist, "index.html")
        abort(404)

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


@login_manager.request_loader
def load_user_from_request(req):
    authorization = req.headers.get("Authorization", "")
    if not authorization.startswith("Bearer "):
        return None
    return user_from_bearer_token(authorization.removeprefix("Bearer ").strip())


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

        if inspect(engine).has_table("post"):
            post_columns = {row[1] for row in db.session.execute(text("PRAGMA table_info(post)"))}
            changed = False
            if "tags" not in post_columns:
                db.session.execute(text("ALTER TABLE post ADD COLUMN tags VARCHAR(160) DEFAULT ''"))
                changed = True
            if "status" not in post_columns:
                db.session.execute(text("ALTER TABLE post ADD COLUMN status VARCHAR(20) DEFAULT 'open' NOT NULL"))
                changed = True
            if "is_pinned" not in post_columns:
                db.session.execute(text("ALTER TABLE post ADD COLUMN is_pinned BOOLEAN DEFAULT 0 NOT NULL"))
                changed = True
            if "is_featured" not in post_columns:
                db.session.execute(text("ALTER TABLE post ADD COLUMN is_featured BOOLEAN DEFAULT 0 NOT NULL"))
                changed = True
            if changed:
                db.session.commit()
        db.create_all()

        if inspect(engine).has_table("chat_message"):
            chat_columns = {row[1] for row in db.session.execute(text("PRAGMA table_info(chat_message)"))}
            changed = False
            if "attachment_name" not in chat_columns:
                db.session.execute(text("ALTER TABLE chat_message ADD COLUMN attachment_name VARCHAR(255) DEFAULT ''"))
                changed = True
            if "attachment_mime" not in chat_columns:
                db.session.execute(text("ALTER TABLE chat_message ADD COLUMN attachment_mime VARCHAR(120) DEFAULT ''"))
                changed = True
            if changed:
                db.session.commit()

        if inspect(engine).has_table("course_review"):
            review_columns = {row[1] for row in db.session.execute(text("PRAGMA table_info(course_review)"))}
            changed = False
            review_defaults = {
                "homework_score": "INTEGER DEFAULT 3 NOT NULL",
                "grading_score": "INTEGER DEFAULT 3 NOT NULL",
                "interaction_score": "INTEGER DEFAULT 3 NOT NULL",
                "difficulty_score": "INTEGER DEFAULT 3 NOT NULL",
                "recommendation_score": "INTEGER DEFAULT 3 NOT NULL",
                "clarity_score": "INTEGER DEFAULT 3 NOT NULL",
                "is_anonymous": "BOOLEAN DEFAULT 0 NOT NULL",
            }
            for column, definition in review_defaults.items():
                if column not in review_columns:
                    db.session.execute(text(f"ALTER TABLE course_review ADD COLUMN {column} {definition}"))
                    changed = True
            if changed:
                db.session.commit()
            db.session.execute(text("CREATE TABLE IF NOT EXISTS app_migration_marker (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)"))
            backfill_done = db.session.execute(
                text("SELECT 1 FROM app_migration_marker WHERE name = 'course_review_three_dimension_backfill'")
            ).first()
            if not backfill_done:
                db.session.execute(
                    text(
                        """
                        UPDATE course_review
                        SET
                            interaction_score = max(1, min(5, CAST(round(score / 2.0) AS INTEGER) + ((id % 3) - 1))),
                            homework_score = max(1, min(5, 6 - CAST(round(score / 2.0) AS INTEGER) + (((id + 1) % 3) - 1))),
                            recommendation_score = max(1, min(5, CAST(round(score / 2.0) AS INTEGER) + CASE WHEN score >= 8 THEN 1 ELSE 0 END - (id % 2))),
                            grading_score = max(1, min(5, CAST(round(score / 2.0) AS INTEGER) + CASE WHEN score >= 8 THEN 1 ELSE 0 END - (id % 2))),
                            difficulty_score = max(1, min(5, 6 - CAST(round(score / 2.0) AS INTEGER) + (((id + 1) % 3) - 1)))
                        WHERE homework_score = grading_score
                          AND grading_score = interaction_score
                          AND interaction_score = difficulty_score
                          AND difficulty_score = recommendation_score
                        """
                    )
                )
                db.session.execute(
                    text(
                        "INSERT INTO app_migration_marker (name, applied_at) VALUES ('course_review_three_dimension_backfill', :applied_at)"
                    ),
                    {"applied_at": datetime.now(UTC).isoformat()},
                )
            six_dim_backfill_done = db.session.execute(
                text("SELECT 1 FROM app_migration_marker WHERE name = 'course_review_six_dimension_backfill'")
            ).first()
            if not six_dim_backfill_done:
                db.session.execute(
                    text(
                        """
                        UPDATE course_review
                        SET
                            clarity_score = max(1, min(5, CAST(round(score / 2.0) AS INTEGER) + CASE WHEN id % 4 IN (0, 1) THEN 1 ELSE 0 END - CASE WHEN score <= 6 THEN 1 ELSE 0 END)),
                            difficulty_score = max(1, min(5, 2 + (id % 4) + CASE WHEN score >= 8 THEN 1 ELSE 0 END)),
                            grading_score = max(1, min(5, recommendation_score + CASE WHEN id % 3 = 0 THEN -1 WHEN id % 3 = 1 THEN 0 ELSE 1 END))
                        """
                    )
                )
                db.session.execute(
                    text(
                        "INSERT INTO app_migration_marker (name, applied_at) VALUES ('course_review_six_dimension_backfill', :applied_at)"
                    ),
                    {"applied_at": datetime.now(UTC).isoformat()},
                )
            db.session.commit()

        if inspect(engine).has_table("user"):
            user_columns = {row[1] for row in db.session.execute(text("PRAGMA table_info(user)"))}
            changed = False
            if "email" not in user_columns:
                db.session.execute(text("ALTER TABLE user ADD COLUMN email VARCHAR(120)"))
                changed = True
            if "campus_department" not in user_columns:
                db.session.execute(text("ALTER TABLE user ADD COLUMN campus_department VARCHAR(80) DEFAULT ''"))
                changed = True
            if "grade" not in user_columns:
                db.session.execute(text("ALTER TABLE user ADD COLUMN grade VARCHAR(30) DEFAULT ''"))
                changed = True
            if "identity_verified" not in user_columns:
                db.session.execute(text("ALTER TABLE user ADD COLUMN identity_verified BOOLEAN DEFAULT 0 NOT NULL"))
                changed = True
            if "notification_muted_types" not in user_columns:
                db.session.execute(text("ALTER TABLE user ADD COLUMN notification_muted_types VARCHAR(160) DEFAULT ''"))
                changed = True
            if "favorites_visibility" not in user_columns:
                db.session.execute(text("ALTER TABLE user ADD COLUMN favorites_visibility VARCHAR(20) DEFAULT 'public' NOT NULL"))
                changed = True
            if "football_badge_key" not in user_columns:
                db.session.execute(text("ALTER TABLE user ADD COLUMN football_badge_key VARCHAR(80) DEFAULT ''"))
                changed = True
            if changed:
                db.session.commit()
            admin_email = app.config.get("ADMIN_EMAIL", "3314926317@qq.com")
            used_emails: set[str] = set()
            users = User.query.order_by(User.id.asc()).all()
            primary_admin_id = None
            for user in users:
                if user.username == "admin" or user.is_admin:
                    user.email = admin_email
                    used_emails.add(admin_email.lower())
                    primary_admin_id = user.id
                    break
            for user in users:
                if user.id == primary_admin_id:
                    user.email = admin_email
                    used_emails.add(admin_email.lower())
                    continue
                current_email = (user.email or "").strip().lower()
                if current_email and current_email not in used_emails:
                    user.email = current_email
                    used_emails.add(current_email)
                    continue
                suffix = sha1(f"{user.id}:{user.username}".encode("utf-8")).hexdigest()[:8]
                email = f"student-{user.id}-{suffix}@campus-bridge.local"
                while email.lower() in used_emails:
                    suffix = sha1(f"{email}:{user.id}".encode("utf-8")).hexdigest()[:8]
                    email = f"student-{user.id}-{suffix}@campus-bridge.local"
                user.email = email
                used_emails.add(email.lower())
            for user in users:
                if not user.favorites_visibility:
                    user.favorites_visibility = "public"
                if not user.football_badge_key:
                    user.football_badge_key = football_badge_key_for(user.id or user.username)
            if users:
                db.session.commit()
            db.session.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS uq_user_email ON user(email) WHERE email IS NOT NULL AND email != ''"))
            db.session.commit()
