"""Explicit registration of optional modules (see ARCHITECTURE.md §4).

The composition root passes a catalog of ModuleSpec objects. Only enabled modules have their
settings loaded and their register function called; disabled modules leave no trace.
"""

from collections.abc import Callable, Mapping, Sequence
from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass, field
from typing import Any

from fastapi import APIRouter, FastAPI
from pydantic import ValidationError
from pydantic_settings import BaseSettings

from app.platform.audit import AuditRecorder
from app.platform.auth.references import UserReference, UserReferenceCheck
from app.platform.constants import ModuleErrors
from app.platform.dashboard import CardProvider
from app.platform.demo import DemoSeed, DemoSeeder
from app.platform.email import EmailSender
from app.platform.imports import SpreadsheetImport
from app.platform.ops.health import HealthCheck

LifespanFactory = Callable[[FastAPI], AbstractAsyncContextManager[None]]


class ModuleConfigError(RuntimeError):
    """Raised at startup when the enabled-module configuration is unusable."""


@dataclass
class Registrar:
    """The only surface through which modules and features attach to the app."""

    app: FastAPI
    api_prefix: str
    lifespans: list[LifespanFactory] = field(default_factory=list)
    audit_recorder: AuditRecorder | None = None
    email_sender: EmailSender | None = None
    dashboard_providers: list[CardProvider] = field(default_factory=list)
    user_references: list[UserReference] = field(default_factory=list)
    demo_seeds: list[DemoSeed] = field(default_factory=list)
    spreadsheet_imports: dict[str, SpreadsheetImport[Any]] = field(default_factory=dict)
    # Path prefix -> largest accepted request body, shared with the request limits middleware.
    body_limits: dict[str, int] = field(default_factory=dict)

    def include_router(self, router: APIRouter, prefix: str = "") -> None:
        full_prefix = f"{self.api_prefix}{prefix}"
        self.app.include_router(router, prefix=full_prefix)
        # Lets metrics name routes by their full template (see ops.metrics.route_of).
        prefixes: list[str] = getattr(self.app.state, "route_prefixes", [])
        if full_prefix not in prefixes:
            prefixes.append(full_prefix)
            self.app.state.route_prefixes = prefixes

    def add_lifespan(self, factory: LifespanFactory) -> None:
        """Register startup/shutdown resources; shutdown runs in reverse order."""
        self.lifespans.append(factory)

    def set_audit_recorder(self, recorder: AuditRecorder) -> None:
        """Provide where audit events are stored. Only one provider may be enabled."""
        if self.audit_recorder is not None:
            raise ModuleConfigError(ModuleErrors.DUPLICATE_PROVIDER.format(provider="audit"))
        self.audit_recorder = recorder

    def set_email_sender(self, sender: EmailSender) -> None:
        """Provide how email is delivered. Only one provider may be enabled."""
        if self.email_sender is not None:
            raise ModuleConfigError(ModuleErrors.DUPLICATE_PROVIDER.format(provider="email"))
        self.email_sender = sender

    def add_dashboard_cards(self, provider: CardProvider) -> None:
        """Contribute stat cards to the home dashboard, shown after the platform's own."""
        self.dashboard_providers.append(provider)

    def add_health_check(self, check: HealthCheck) -> None:
        """Report an outside system's health on System Health and raise alerts when it is down."""
        self.app.state.ops.health.add(check)

    def add_user_reference(self, name: str, check: UserReferenceCheck) -> None:
        """Declare records that refer to user accounts (see auth/references.py).

        Register one for every table with a foreign key to `auth_users`: deleting an account
        then anonymises it instead of removing the row while the check reports data.
        """
        self.user_references.append(UserReference(name, check))

    def add_demo_seeder(self, name: str, seeder: DemoSeeder) -> None:
        """Contribute sample data to `python -m app.manage seed-demo` (see platform/demo.py).

        Seeders run in registration order, after the demo accounts exist, in one transaction.
        They must be idempotent: skip what an earlier run added.
        """
        self.demo_seeds.append(DemoSeed(name, seeder))

    def add_spreadsheet_import(self, definition: SpreadsheetImport[Any]) -> None:
        """Let users add many records from an Excel workbook (see platform/imports.py).

        Only used when the `spreadsheet_import` module is enabled; otherwise it is ignored.
        """
        if definition.key in self.spreadsheet_imports:
            raise ModuleConfigError(ModuleErrors.DUPLICATE_IMPORT.format(key=definition.key))
        self.spreadsheet_imports[definition.key] = definition

    def allow_body_size(self, prefix: str, max_bytes: int) -> None:
        """Accept request bodies up to `max_bytes` under `prefix` (relative to the API prefix)."""
        self.body_limits[f"{self.api_prefix}{prefix}"] = max_bytes


@dataclass(frozen=True)
class ModuleSpec:
    name: str
    register: Callable[[Registrar, Any], None]
    settings_cls: type[BaseSettings] | None = None
    requires: tuple[str, ...] = ()
    # Placeholder environment values for required settings, used only to export the API contract.
    contract_env: Mapping[str, str] = field(default_factory=dict)


@dataclass(frozen=True)
class EnabledModule:
    spec: ModuleSpec
    settings: BaseSettings | None


def _describe(exc: ValidationError) -> str:
    # Never include input values: module settings often contain secrets.
    return "; ".join(
        f"{'.'.join(str(part) for part in err['loc']) or '<root>'}: {err['msg']}"
        for err in exc.errors(include_input=False, include_url=False)
    )


def resolve_modules(enabled: Sequence[str], catalog: Sequence[ModuleSpec]) -> list[EnabledModule]:
    by_name = {spec.name: spec for spec in catalog}

    seen: set[str] = set()
    for name in enabled:
        if name in seen:
            raise ModuleConfigError(ModuleErrors.DUPLICATE.format(name=name))
        seen.add(name)

    unknown = [name for name in enabled if name not in by_name]
    if unknown:
        raise ModuleConfigError(
            ModuleErrors.UNKNOWN.format(
                names=", ".join(unknown), available=", ".join(sorted(by_name)) or "none"
            )
        )

    resolved: list[EnabledModule] = []
    for name in enabled:
        spec = by_name[name]
        missing = [req for req in spec.requires if req not in seen]
        if missing:
            raise ModuleConfigError(
                ModuleErrors.MISSING_PREREQUISITE.format(name=name, missing=", ".join(missing))
            )
        settings: BaseSettings | None = None
        if spec.settings_cls is not None:
            try:
                settings = spec.settings_cls()
            except ValidationError as exc:
                raise ModuleConfigError(
                    ModuleErrors.INVALID_SETTINGS.format(name=name, problems=_describe(exc))
                ) from None
        resolved.append(EnabledModule(spec=spec, settings=settings))
    return resolved
