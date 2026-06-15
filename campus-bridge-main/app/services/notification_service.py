from ..extensions import db
from ..models import Notification, User


def create_notification(
    user: User,
    notification_type: str,
    title: str,
    content: str = "",
    target_type: str | None = None,
    target_id: int | None = None,
) -> Notification | None:
    if not user:
        return None
    notice = Notification(
        user=user,
        type=notification_type,
        title=title,
        content=content,
        target_type=target_type,
        target_id=target_id,
    )
    db.session.add(notice)
    return notice

