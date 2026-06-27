from __future__ import annotations

import random
import smtplib
from datetime import timedelta
from email.message import EmailMessage

from flask import current_app
from werkzeug.security import check_password_hash, generate_password_hash

from ..extensions import db
from ..models import EmailVerificationCode, User, utcnow


PURPOSE_LABELS = {
    "register": "注册账号",
    "reset_password": "找回密码",
    "change_password": "修改密码",
}


class EmailVerificationError(ValueError):
    pass


class EmailDeliveryError(RuntimeError):
    pass


def normalize_email(value: str) -> str:
    return (value or "").strip().lower()


def is_valid_email(value: str) -> bool:
    email = normalize_email(value)
    if len(email) > 120 or "@" not in email:
        return False
    local, _, domain = email.partition("@")
    return bool(local and domain and "." in domain and " " not in email)


def create_and_send_code(email: str, purpose: str, user: User | None = None) -> dict:
    email = normalize_email(email)
    if not is_valid_email(email):
        raise EmailVerificationError("请输入有效邮箱。")
    if purpose not in PURPOSE_LABELS:
        raise EmailVerificationError("验证码类型不正确。")

    now = utcnow()
    code = f"{random.SystemRandom().randrange(100000, 1000000)}"
    expires_at = now + timedelta(minutes=current_app.config["EMAIL_CODE_EXPIRES_MINUTES"])

    EmailVerificationCode.query.filter(
        EmailVerificationCode.email == email,
        EmailVerificationCode.purpose == purpose,
        EmailVerificationCode.used_at.is_(None),
        EmailVerificationCode.expires_at >= now,
    ).update({"used_at": now})

    record = EmailVerificationCode(
        email=email,
        purpose=purpose,
        code_hash=generate_password_hash(code),
        user=user,
        expires_at=expires_at,
    )
    db.session.add(record)
    db.session.flush()

    _send_email_code(email, code, purpose)
    db.session.commit()

    payload = {"expiresInMinutes": current_app.config["EMAIL_CODE_EXPIRES_MINUTES"]}
    if current_app.config.get("TESTING") or current_app.config.get("EMAIL_CODE_TEST_ECHO"):
        payload["devCode"] = code
    return payload


def verify_code(email: str, purpose: str, code: str, user: User | None = None) -> None:
    email = normalize_email(email)
    code = (code or "").strip()
    if purpose not in PURPOSE_LABELS or not code:
        raise EmailVerificationError("验证码不正确。")
    now = utcnow()
    query = EmailVerificationCode.query.filter(
        EmailVerificationCode.email == email,
        EmailVerificationCode.purpose == purpose,
        EmailVerificationCode.used_at.is_(None),
        EmailVerificationCode.expires_at >= now,
    )
    if user is not None:
        query = query.filter(EmailVerificationCode.user_id == user.id)
    record = query.order_by(EmailVerificationCode.created_at.desc()).first()
    if not record or not check_password_hash(record.code_hash, code):
        raise EmailVerificationError("验证码不正确或已过期。")
    record.used_at = now


def _send_email_code(email: str, code: str, purpose: str) -> None:
    username = current_app.config.get("MAIL_USERNAME")
    password = current_app.config.get("MAIL_PASSWORD")
    sender = current_app.config.get("MAIL_DEFAULT_SENDER") or username
    if current_app.config.get("TESTING") or current_app.config.get("EMAIL_CODE_TEST_ECHO"):
        current_app.logger.info("Email verification code for %s/%s: %s", email, purpose, code)
        return
    if not username or not password or not sender:
        raise EmailDeliveryError("SMTP 未配置完整，请先设置 MAIL_USERNAME 和 MAIL_PASSWORD。")

    label = PURPOSE_LABELS[purpose]
    message = EmailMessage()
    message["Subject"] = f"Campus Bridge {label}验证码"
    message["From"] = sender
    message["To"] = email
    message.set_content(
        "\n".join(
            [
                f"你正在进行 Campus Bridge {label}。",
                f"验证码：{code}",
                f"有效期：{current_app.config['EMAIL_CODE_EXPIRES_MINUTES']} 分钟。",
                "如果不是你本人操作，请忽略这封邮件。",
            ]
        )
    )

    server = current_app.config["MAIL_SERVER"]
    port = current_app.config["MAIL_PORT"]
    timeout = current_app.config["MAIL_TIMEOUT_SECONDS"]
    try:
        if current_app.config.get("MAIL_USE_SSL"):
            with smtplib.SMTP_SSL(server, port, timeout=timeout) as smtp:
                smtp.login(username, password)
                smtp.send_message(message)
        else:
            with smtplib.SMTP(server, port, timeout=timeout) as smtp:
                if current_app.config.get("MAIL_USE_TLS"):
                    smtp.starttls()
                smtp.login(username, password)
                smtp.send_message(message)
    except Exception as exc:  # pragma: no cover - depends on external SMTP.
        current_app.logger.exception("Failed to send email verification code")
        raise EmailDeliveryError("验证码邮件发送失败，请检查 SMTP 授权码或网络连接。") from exc
