"""Scrub secrets and tokens from log lines, as a safety net: code should not log them at all.

Applied to every record (app and library) before it is rendered. Keys whose name suggests a
secret are replaced; text values are searched for bearer tokens, JWTs, cookie headers and
password assignments.
"""

import re
from collections.abc import Mapping, MutableMapping
from typing import Any

REDACTED = "[redacted]"
_SECRET_KEY = re.compile(
    r"(pass(word|wd)?|secret|token|authori[sz]ation|cookie|csrf|api[_-]?key|session[_-]?id|"
    r"credential|private[_-]?key)",
    re.IGNORECASE,
)
# Keys that look secret but are safe and useful to keep.
_SAFE_KEYS = frozenset({"request_id", "token_count", "password_changed"})
_TEXT_PATTERNS = (
    # Authorization: Bearer xxx / Basic xxx
    (re.compile(r"(?i)\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]{8,}"), r"\1 " + REDACTED),
    # JSON Web Tokens
    (re.compile(r"\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}"), REDACTED),
    # password=..., "token": "...", secret: ...
    (
        re.compile(
            r"(?i)\b(password|passwd|pwd|secret|token|api[_-]?key)(\"?\s*[:=]\s*\"?)[^\s\",;&]+"
        ),
        r"\1\2" + REDACTED,
    ),
    # cookie values: name=value; name2=value2
    (re.compile(r"(?i)\b(cookie|set-cookie)(\s*:\s*)[^\n]+"), r"\1\2" + REDACTED),
)
MAX_DEPTH = 5


def redact_text(text: str) -> str:
    for pattern, replacement in _TEXT_PATTERNS:
        text = pattern.sub(replacement, text)
    return text


def _redact(value: Any, depth: int) -> Any:
    if depth > MAX_DEPTH:
        return value
    if isinstance(value, str):
        return redact_text(value)
    if isinstance(value, Mapping):
        return {key: _redact_item(key, item, depth + 1) for key, item in value.items()}
    if isinstance(value, list | tuple):
        return type(value)(_redact(item, depth + 1) for item in value)
    return value


def _redact_item(key: object, value: Any, depth: int) -> Any:
    if isinstance(key, str) and key not in _SAFE_KEYS and _SECRET_KEY.search(key):
        return REDACTED if value not in (None, "") else value
    return _redact(value, depth)


def redact_event(
    _logger: Any, _method: str, event_dict: MutableMapping[str, Any]
) -> MutableMapping[str, Any]:
    """structlog processor."""
    for key in list(event_dict):
        event_dict[key] = _redact_item(key, event_dict[key], 0)
    return event_dict
