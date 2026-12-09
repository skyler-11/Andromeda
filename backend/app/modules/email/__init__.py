"""Email notifications: queue mail in the database and deliver it over SMTP in the background.

Enable with APP_MODULES=email and the EMAIL_* settings (see README.md). When disabled, queued
messages are discarded, no routes exist and no delivery worker runs.
"""

from datetime import datetime

from app.modules.email.constants import HEALTH_CHECK_NAME, HEALTH_CHECK_SECONDS, MODULE_NAME
from app.modules.email.dashboard import email_cards
from app.modules.email.delivery import delivery_lifespan
from app.modules.email.routes import router
from app.modules.email.sender import OutboxEmailSender
from app.modules.email.settings import EmailSettings
from app.modules.email.transport import SmtpTransport
from app.platform.modules import ModuleSpec, Registrar
from app.platform.ops.health import HealthCheck
from app.platform.tls import ssl_context


def register(registrar: Registrar, settings: EmailSettings) -> None:
    state = registrar.app.state
    platform = state.settings
    transport = SmtpTransport(settings, ssl_context(platform), platform.name)

    # One clock for the whole app (tests replace it), read at call time.
    def clock() -> datetime:
        now: datetime = state.auth.clock()
        return now

    registrar.set_email_sender(OutboxEmailSender(clock))
    registrar.include_router(router)
    registrar.add_dashboard_cards(email_cards)
    registrar.add_lifespan(
        delivery_lifespan(transport, settings.max_attempts, settings.poll_seconds, clock)
    )
    registrar.add_health_check(
        HealthCheck(
            name=HEALTH_CHECK_NAME,
            check=transport.probe,
            timeout_seconds=settings.timeout_seconds + 1,
            interval_seconds=HEALTH_CHECK_SECONDS,
        )
    )


EMAIL = ModuleSpec(
    name=MODULE_NAME,
    register=register,
    settings_cls=EmailSettings,
    contract_env={"EMAIL_SMTP_HOST": "smtp.example.test", "EMAIL_FROM_ADDRESS": "app@example.test"},
)
