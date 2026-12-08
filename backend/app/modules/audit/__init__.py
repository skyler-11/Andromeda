"""Audit log: stores the platform's audit events and lets administrators review them.

Enable with APP_MODULES=audit. When disabled, events are discarded, no routes exist and no
retention job runs; already stored events are kept.
"""

from app.modules.audit.constants import MODULE_NAME
from app.modules.audit.recorder import DatabaseAuditRecorder
from app.modules.audit.retention import retention_lifespan
from app.modules.audit.routes import router
from app.modules.audit.settings import AuditSettings
from app.platform.modules import ModuleSpec, Registrar


def register(registrar: Registrar, settings: AuditSettings) -> None:
    registrar.set_audit_recorder(DatabaseAuditRecorder())
    registrar.include_router(router)
    registrar.add_lifespan(retention_lifespan(settings.retention_days))


AUDIT = ModuleSpec(name=MODULE_NAME, register=register, settings_cls=AuditSettings)
