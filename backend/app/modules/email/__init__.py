"""Email notifications: queue mail in the database and deliver it over SMTP in the background.

Enable with APP_MODULES=email and the EMAIL_* settings (see README.md). When disabled, queued
messages are discarded, no routes exist and no delivery worker runs.
"""

from app.modules.email.constants import MODULE_NAME
from app.modules.email.delivery import delivery_lifespan
from app.modules.email.routes import router
from app.modules.email.sender import OutboxEmailSender
from app.modules.email.settings import EmailSettings
from app.modules.email.transport import SmtpTransport
from app.platform.modules import ModuleSpec, Registrar
from app.platform.tls import ssl_context


def register(registrar: Registrar, settings: EmailSettings) -> None:
    platform = registrar.app.state.settings
    transport = SmtpTransport(settings, ssl_context(platform), platform.name)
    registrar.set_email_sender(OutboxEmailSender())
    registrar.include_router(router)
    registrar.add_lifespan(
        delivery_lifespan(transport, settings.max_attempts, settings.poll_seconds)
    )


EMAIL = ModuleSpec(
    name=MODULE_NAME,
    register=register,
    settings_cls=EmailSettings,
    contract_env={"EMAIL_SMTP_HOST": "smtp.example.test", "EMAIL_FROM_ADDRESS": "app@example.test"},
)
