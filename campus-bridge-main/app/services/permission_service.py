from flask_login import AnonymousUserMixin


def _is_restricted(user, punishment_type: str) -> bool:
    if not user or isinstance(user, AnonymousUserMixin) or not user.is_authenticated:
        return True
    return user.has_active_punishment(punishment_type)


def can_post(user) -> tuple[bool, str]:
    if not user or not user.is_authenticated:
        return False, "请先登录后再发布帖子。"
    if user.has_active_punishment("ban"):
        return False, "你的账号仍在封禁期内，暂时不能发布内容。"
    if user.has_active_punishment("no_post"):
        return False, "你当前被限制发帖，请等待处罚到期。"
    return True, ""


def can_comment(user) -> tuple[bool, str]:
    if not user or not user.is_authenticated:
        return False, "请先登录后再发表评论。"
    if user.has_active_punishment("ban"):
        return False, "你的账号仍在封禁期内，暂时不能评论。"
    if user.has_active_punishment("no_comment"):
        return False, "你当前被限制评论，请等待处罚到期。"
    return True, ""


def can_review_course(user) -> tuple[bool, str]:
    if not user or not user.is_authenticated:
        return False, "请先登录后再提交课程评价。"
    if user.has_active_punishment("ban"):
        return False, "你的账号仍在封禁期内，暂时不能评价课程。"
    if user.has_active_punishment("no_course_review"):
        return False, "你当前被限制课程评价，请等待处罚到期。"
    return True, ""

