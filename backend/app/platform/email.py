"""Outgoing email interface: the platform describes messages, an optional module delivers them.

Senders queue the message in the caller's database session, so it is sent only if the change it
belongs to commits. Delivery happens later, outside the request.
"""

import re
from dataclasses import dataclass
from html import escape
from typing import Protocol

from fastapi import Request
from sqlalchemy.orm import Session

from app.platform.constants import EmailErrors, LogEvents
from app.platform.logging import get_logger

EMAIL_PATTERN = re.compile(r"^[^@\s<>,;\"']+@[^@\s<>,;\"']+\.[^@\s<>,;\"']+$")
MAX_RECIPIENTS = 20
MAX_SUBJECT_LENGTH = 300
# Neutral accent so emails look consistent with the default theme; apps may restyle.
EMAIL_ACCENT = "#2B2D80"


@dataclass(frozen=True)
class EmailMessage:
    to: tuple[str, ...]
    subject: str
    text: str
    html: str | None = None

    def __post_init__(self) -> None:
        if not 1 <= len(self.to) <= MAX_RECIPIENTS:
            raise ValueError(EmailErrors.RECIPIENT_COUNT.format(limit=MAX_RECIPIENTS))
        for address in self.to:
            if not EMAIL_PATTERN.fullmatch(address):
                raise ValueError(EmailErrors.INVALID_ADDRESS)
        # Line breaks in headers would let input add headers of its own.
        if "\r" in self.subject or "\n" in self.subject:
            raise ValueError(EmailErrors.SUBJECT_LINE_BREAK)
        if not self.subject.strip() or len(self.subject) > MAX_SUBJECT_LENGTH:
            raise ValueError(EmailErrors.SUBJECT_LENGTH.format(limit=MAX_SUBJECT_LENGTH))


class EmailSender(Protocol):
    def queue(self, session: Session, message: EmailMessage) -> None:
        """Add the message to `session`; it is delivered after the caller commits."""


class NullEmailSender:
    """Used when no email module is enabled: messages are logged (subject only) and dropped."""

    def queue(self, session: Session, message: EmailMessage) -> None:
        get_logger().info(LogEvents.EMAIL_DISCARDED, recipients=len(message.to))


def get_email_sender(request: Request) -> EmailSender:
    sender: EmailSender = request.app.state.email
    return sender


def compose(
    app_name: str,
    heading: str,
    paragraphs: list[str],
    action: tuple[str, str] | None = None,
) -> tuple[str, str]:
    """Plain-text and HTML bodies in the shared layout. `action` is (label, absolute URL)."""
    text_parts = [heading, "", *paragraphs]
    if action is not None:
        text_parts += ["", f"{action[0]}: {action[1]}"]
    text_parts += ["", f"-- {app_name}"]

    body = "".join(f'<p style="margin:0 0 12px">{escape(p)}</p>' for p in paragraphs)
    if action is not None:
        label, url = escape(action[0]), escape(action[1], quote=True)
        body += (
            f'<p style="margin:20px 0"><a href="{url}" style="background:{EMAIL_ACCENT};'
            'color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none">'
            f"{label}</a></p>"
        )
    html = (
        '<!doctype html><html><body style="margin:0;background:#f4f6fb;'
        'font-family:Segoe UI,Arial,sans-serif;color:#1e293b">'
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">'
        '<tr><td align="center" style="padding:24px">'
        '<table role="presentation" width="560" cellpadding="0" cellspacing="0" '
        'style="background:#ffffff;border-radius:8px;overflow:hidden">'
        f'<tr><td style="background:{EMAIL_ACCENT};color:#ffffff;padding:14px 24px;'
        f'font-weight:600">{escape(app_name)}</td></tr>'
        f'<tr><td style="padding:24px"><h1 style="font-size:18px;margin:0 0 16px">'
        f"{escape(heading)}</h1>{body}</td></tr>"
        "</table></td></tr></table></body></html>"
    )
    return "\n".join(text_parts), html
