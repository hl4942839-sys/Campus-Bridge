from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
import re
import unicodedata


MODERATION_BLOCK_MESSAGE = "本站禁止色情血腥暴力内容，请文明发言，共建良好网络空间。"

WORD_FILES = {
    "sexual": ("色情类型.txt", "色情词库.txt"),
    "violent": ("暴恐词库.txt", "涉枪涉爆.txt", "课程作业补充词库.txt"),
}

DATA_DIR = Path(__file__).resolve().parents[1] / "data" / "content_moderation"
END = "__end__"


@dataclass(frozen=True)
class ModerationHit:
    field: str
    category: str


def scan_text_fields(fields: dict[str, str | None]) -> list[ModerationHit]:
    matcher = _matcher()
    hits: list[ModerationHit] = []
    for field, value in fields.items():
        category = matcher.match(value or "")
        if category:
            hits.append(ModerationHit(field=field, category=category))
    return hits


class _DfaSensitiveMatcher:
    def __init__(self, terms_by_category: dict[str, set[str]]) -> None:
        self.root: dict[str, dict] = {}
        for category, terms in terms_by_category.items():
            for term in terms:
                self._add(term, category)

    def match(self, value: str) -> str | None:
        text = _normalize(value)
        for start in range(len(text)):
            node = self.root
            index = start
            while index < len(text) and text[index] in node:
                node = node[text[index]]
                if END in node:
                    return node[END]
                index += 1
        return None

    def _add(self, term: str, category: str) -> None:
        node = self.root
        for char in term:
            node = node.setdefault(char, {})
        node[END] = category


@lru_cache(maxsize=1)
def _matcher() -> _DfaSensitiveMatcher:
    return _DfaSensitiveMatcher(_load_terms())


def _load_terms() -> dict[str, set[str]]:
    terms_by_category: dict[str, set[str]] = {category: set() for category in WORD_FILES}
    for category, filenames in WORD_FILES.items():
        for filename in filenames:
            path = DATA_DIR / filename
            if not path.exists():
                continue
            for raw_line in path.read_text(encoding="utf-8", errors="ignore").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#"):
                    continue
                # The downloaded lexicon mixes one-term-per-line and punctuation-separated formats.
                for part in re.split(r"[,\s，、|/]+", line):
                    term = _normalize(part)
                    if len(term) >= 2:
                        terms_by_category[category].add(term)
    return terms_by_category


def _normalize(value: str) -> str:
    text = unicodedata.normalize("NFKC", value).casefold()
    chars: list[str] = []
    for char in text:
        category = unicodedata.category(char)
        if category[0] in {"C", "P", "S", "Z"}:
            continue
        chars.append(char)
    return "".join(chars)
