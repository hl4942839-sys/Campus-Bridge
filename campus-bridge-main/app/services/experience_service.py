from datetime import date

from ..extensions import db
from ..models import ExperienceLog, User


LEVELS = [
    (0, 99, "Lv.1", "小学生"),
    (100, 299, "Lv.2", "初中生"),
    (300, 699, "Lv.3", "高中生"),
    (700, 1499, "Lv.4", "本科生"),
    (1500, 2999, "Lv.5", "硕士生"),
    (3000, 10**9, "Lv.6", "博士生"),
]


def get_user_level(experience: int) -> dict:
    for start, end, code, name in LEVELS:
        if start <= experience <= end:
            next_exp = end + 1 if end < 10**9 else end
            progress = 100 if end >= 10**9 else int(((experience - start) / max(1, end - start + 1)) * 100)
            return {
                "code": code,
                "name": name,
                "start": start,
                "end": end,
                "next_exp": next_exp,
                "progress": max(0, min(100, progress)),
            }
    return {"code": "Lv.1", "name": "小学生", "start": 0, "end": 99, "next_exp": 100, "progress": 0}


def add_experience(user: User, points: int, action: str, description: str = "") -> None:
    if not user:
        return
    user.experience = max(0, (user.experience or 0) + points)
    db.session.add(ExperienceLog(user=user, points=points, action=action, description=description))


def grant_daily_login_exp(user: User) -> bool:
    today = date.today()
    if user.last_login_date == today:
        return False
    user.last_login_date = today
    add_experience(user, 5, "daily_login", "每日首次登录")
    return True

