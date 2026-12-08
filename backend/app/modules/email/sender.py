from collections.abc import Callable
from datetime import datetime

from sqlalchemy.orm import Session

from app.modules.email.constants import OutboxStatus
from app.modules.email.models import OutboxEmail
from app.platform.database import utcnow
from app.platform.email import EmailMessage


class OutboxEmailSender:
    """Queues messages in `email_outbox` within the caller's transaction."""

    def __init__(self, clock: Callable[[], datetime] = utcnow) -> None:
        self.clock = clock

    def queue(self, session: Session, message: EmailMessage) -> None:
        now = self.clock()
        session.add(
            OutboxEmail(
                created_at=now,
                recipients=",".join(message.to),
                subject=message.subject,
                body_text=message.text,
                body_html=message.html,
                status=OutboxStatus.PENDING,
                attempts=0,
                next_attempt_at=now,
            )
        )
