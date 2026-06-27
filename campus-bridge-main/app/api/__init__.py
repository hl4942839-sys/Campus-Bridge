from flask import Blueprint

from .admin import bp as admin_bp
from .auth import bp as auth_bp
from .chat import bp as chat_bp
from .courses import bp as courses_bp
from .forum import bp as forum_bp
from .notifications import bp as notifications_bp
from .profiles import bp as profiles_bp
from .search import bp as search_bp


api_bp = Blueprint("api", __name__, url_prefix="/api")

api_bp.register_blueprint(auth_bp, url_prefix="/auth")
api_bp.register_blueprint(forum_bp, url_prefix="/forum")
api_bp.register_blueprint(courses_bp, url_prefix="/courses")
api_bp.register_blueprint(profiles_bp, url_prefix="/profiles")
api_bp.register_blueprint(chat_bp, url_prefix="/chat")
api_bp.register_blueprint(notifications_bp, url_prefix="/notifications")
api_bp.register_blueprint(admin_bp, url_prefix="/admin")
api_bp.register_blueprint(search_bp, url_prefix="/search")
