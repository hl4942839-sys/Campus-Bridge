from urllib.parse import urlsplit, urlunsplit

from flask import request


def safe_redirect_target(target: str | None) -> str | None:
    if not target:
        return None
    target = target.strip()
    parsed = urlsplit(target)
    if parsed.scheme or parsed.netloc:
        current_host = urlsplit(request.host_url).netloc
        if parsed.scheme not in {"http", "https"} or parsed.netloc != current_host:
            return None
        target = urlunsplit(("", "", parsed.path or "/", parsed.query, parsed.fragment))
    if not target.startswith("/") or target.startswith(("//", "\\")):
        return None
    return target


def safe_referrer(default_location: str) -> str:
    return safe_redirect_target(request.referrer) or default_location
