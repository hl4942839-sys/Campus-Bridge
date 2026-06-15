from __future__ import annotations

import re

from flask import url_for
from markupsafe import Markup, escape


YELLOW_BEAN_EMOJIS = [
    {"key": "smile", "label": "微笑", "file": "assets/emojis/yellowbean/smile.svg"},
    {"key": "laugh", "label": "大笑", "file": "assets/emojis/yellowbean/laugh.svg"},
    {"key": "cry", "label": "流泪", "file": "assets/emojis/yellowbean/cry.svg"},
    {"key": "thinking", "label": "思考", "file": "assets/emojis/yellowbean/thinking.svg"},
    {"key": "thumb", "label": "点赞", "file": "assets/emojis/yellowbean/thumb.svg"},
    {"key": "awkward", "label": "尴尬", "file": "assets/emojis/yellowbean/awkward.svg"},
    {"key": "angry", "label": "生气", "file": "assets/emojis/yellowbean/angry.svg"},
    {"key": "sleepy", "label": "困了", "file": "assets/emojis/yellowbean/sleepy.svg"},
]

YELLOW_BEAN_BY_KEY = {emoji["key"]: emoji for emoji in YELLOW_BEAN_EMOJIS}
YELLOW_BEAN_TOKEN_RE = re.compile(r"\[yd:([a-z0-9_-]+)\]")


def render_rich_text(value: str | None) -> Markup:
    safe_text = str(escape(value or ""))

    def replace_token(match: re.Match[str]) -> str:
        emoji = YELLOW_BEAN_BY_KEY.get(match.group(1))
        if not emoji:
            return match.group(0)
        src = url_for("static", filename=emoji["file"])
        label = escape(emoji["label"])
        return f'<img class="yellowbean-emoji" src="{src}" alt="{label}" title="{label}" loading="lazy">'

    rendered = YELLOW_BEAN_TOKEN_RE.sub(replace_token, safe_text)
    return Markup(rendered.replace("\n", "<br>"))
