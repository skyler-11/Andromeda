"""Audit log: stores the platform's audit events and lets administrators review them.

Enable with APP_MODULES=audit. When disabled, events are discarded, no routes exist and no
retention job runs; already stored events are kept.
"""

from app.modules.audit.constants import MODULE_NAME
from app.modules.audit.dashboard import audit_cards
from app.modules.audit.recorder import DatabaseAuditRecorder
from app.modules.audit.retention import retention_lifespan
from app.modules.audit.routes import router
from app.modules.audit.settings import AuditSettings
from app.platform.modules import ModuleSpec, Registrar


def register(registrar: Registrar, settings: AuditSettings) -> None:
    state = registrar.app.state
    # One clock for the whole app (tests replace it), read at call time.
    registrar.set_audit_recorder(DatabaseAuditRecorder(clock=lambda: state.auth.clock()))
    registrar.include_router(router)
    registrar.add_lifespan(retention_lifespan(settings.retention_days))
    registrar.add_dashboard_cards(audit_cards)


AUDIT = ModuleSpec(name=MODULE_NAME, register=register, settings_cls=AuditSettings)
