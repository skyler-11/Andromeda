"""Optional shared calendar."""

from app.modules.calendar.routes import router
from app.platform.modules import ModuleSpec, Registrar


def register(registrar: Registrar, settings: object) -> None:
    registrar.include_router(router)


CALENDAR = ModuleSpec(name="calendar", register=register)
