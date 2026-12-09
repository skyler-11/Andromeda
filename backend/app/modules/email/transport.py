"""SMTP delivery. TLS trust comes from the platform (APP_CA_BUNDLE), so a corporate CA works."""

import smtplib
import ssl
from email.message import EmailMessage as MimeMessage
from email.utils import formataddr, formatdate, make_msgid
from typing import Protocol

from app.modules.email.models import OutboxEmail
from app.modules.email.settings import EmailSettings


class Transport(Protocol):
    def send(self, email: OutboxEmail) -> None:
        """Deliver one message or raise; the caller records the outcome."""


class SmtpTransport:
    def __init__(self, settings: EmailSettings, context: ssl.SSLContext, app_name: str) -> None:
        self.settings = settings
        self.context = context
        self.sender = formataddr((settings.from_name or app_name, settings.from_address))

    def build(self, email: OutboxEmail) -> MimeMessage:
        message = MimeMessage()
        message["From"] = self.sender
        message["To"] = ", ".join(email.recipients.split(","))
        message["Subject"] = email.subject
        message["Date"] = formatdate(localtime=False)
        message["Message-ID"] = make_msgid(domain=self.settings.from_address.split("@", 1)[1])
        message.set_content(email.body_text)
        if email.body_html:
            message.add_alternative(email.body_html, subtype="html")
        return message

    def _connect(self) -> smtplib.SMTP:
        settings = self.settings
        client: smtplib.SMTP
        if settings.smtp_security == "ssl":
            client = smtplib.SMTP_SSL(
                settings.smtp_host,
                settings.smtp_port,
                timeout=settings.timeout_seconds,
                context=self.context,
            )
        else:
            client = smtplib.SMTP(
                settings.smtp_host, settings.smtp_port, timeout=settings.timeout_seconds
            )
        try:
            if settings.smtp_security == "starttls":
                client.starttls(context=self.context)
        except BaseException:
            client.close()
            raise
        return client

    def send(self, email: OutboxEmail) -> None:
        settings = self.settings
        message = self.build(email)
        with self._connect() as client:
            if settings.smtp_username and settings.smtp_password:
                client.login(settings.smtp_username, settings.smtp_password.get_secret_value())
            client.send_message(message)

    def probe(self) -> None:
        """Connect, negotiate TLS and say hello, without signing in, so a health check can never
        lock the account; raises when the server is unreachable."""
        with self._connect() as client:
            status, _ = client.noop()
            if status != 250:
                raise smtplib.SMTPResponseException(status, b"NOOP refused")
