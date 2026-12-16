"""Composition root: the only place that wires platform, optional modules and app features."""

from collections.abc import AsyncIterator, Sequence
from contextlib import AsyncExitStack, asynccontextmanager

from fastapi import FastAPI

from app.features import register_features
from app.modules import MODULE_CATALOG
from app.platform import dashboard_routes, routes
from app.platform.audit import NullAuditRecorder
from app.platform.auth import routes as auth_routes
from app.platform.auth import user_routes
from app.platform.auth.rate_limits import AuthRateLimits
from app.platform.auth.service import AuthRuntime
from app.platform.constants import LogEvents
from app.platform.database import Database
from app.platform.email import NullEmailSender
from app.platform.errors import register_error_handlers
from app.platform.logging import configure_logging, get_logger
from app.platform.middleware import RequestContextMiddleware
from app.platform.modules import LifespanFactory, ModuleSpec, Registrar, resolve_modules
from app.platform.ops import log_files, log_stream, monitoring_routes
from app.platform.ops import logs as ops_logs
from app.platform.ops import routes as ops_routes
from app.platform.ops.alerts import AlertService
from app.platform.ops.backup import BackupService
from app.platform.ops.cleanup import clean_up
from app.platform.ops.constants import (
    BACKUP_CHECK_SECONDS,
    CLEANUP_INTERVAL_SECONDS,
    JOB_BACKUP,
    JOB_CLEANUP,
    JOB_MONITOR,
    OpsLogEvents,
)
from app.platform.ops.history import TrafficHistory
from app.platform.ops.metrics import MetricsMiddleware
from app.platform.ops.monitor import monitor_once
from app.platform.ops.periodic import periodic_lifespan
from app.platform.ops.state import Operations
from app.platform.protection import RateLimitMiddleware, RequestLimitsMiddleware
from app.platform.rate_limit import SlidingWindowLimiter
from app.platform.settings import PlatformSettings
from app.platform.spa import mount_spa
from app.platform.startup_checks import check_production_settings
from app.version import APP_VERSION


def create_app(
    settings: PlatformSettings | None = None,
    module_catalog: Sequence[ModuleSpec] = MODULE_CATALOG,
) -> FastAPI:
    settings = settings or PlatformSettings()
    check_production_settings(settings)
    configure_logging(settings)
    log = get_logger()
    enabled = resolve_modules(settings.modules, module_catalog)
    auth_runtime = AuthRuntime.from_settings(settings)
    database = Database(settings.database_url, settings.db)
    history = TrafficHistory(settings.apdex_threshold_ms)
    # The email provider is registered by a module later; look it up when an alert is sent.
    alerts = AlertService(
        database,
        lambda: app.state.email,
        settings.alert_emails,
        settings.name,
        settings.public_url,
    )
    ops = Operations.create(database, BackupService.from_settings(settings), history, alerts)
    prefix = settings.api_prefix
    platform_jobs = _platform_jobs(settings, database, ops, auth_runtime)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        async with AsyncExitStack() as stack:
            stack.callback(database.dispose)
            stack.callback(ops.health.close)
            for factory in [*platform_jobs, *registrar.lifespans]:
                await stack.enter_async_context(factory(app))
            log.info(LogEvents.STARTUP, modules=[m.spec.name for m in enabled])
            yield
            log.info(LogEvents.SHUTDOWN)

    is_production = settings.environment == "production"
    app = FastAPI(
        title=settings.name,
        version=APP_VERSION,
        lifespan=lifespan,
        openapi_url=f"{prefix}/openapi.json",
        docs_url=None if is_production else f"{prefix}/docs",
        redoc_url=None,
    )
    app.state.settings = settings
    app.state.database = database
    app.state.app_version = APP_VERSION
    app.state.auth = auth_runtime
    app.state.enabled_modules = tuple(m.spec.name for m in enabled)
    app.state.auth_limits = AuthRateLimits.from_settings(settings)
    app.state.ops = ops
    # Fixed prefixes routers are included under; metrics use them to name routes.
    app.state.route_prefixes = [prefix]

    register_error_handlers(app)
    # Filled in while modules register; the middleware reads it per request.
    body_limits: dict[str, int] = {}
    _add_middleware(app, settings, ops, body_limits)
    for router in PLATFORM_ROUTERS:
        app.include_router(router, prefix=prefix)

    registrar = Registrar(app=app, api_prefix=prefix, body_limits=body_limits)
    for module in enabled:
        module.spec.register(registrar, module.settings)
        log.info(LogEvents.MODULE_ENABLED, module=module.spec.name)
    register_features(registrar)
    app.state.audit = registrar.audit_recorder or NullAuditRecorder()
    app.state.email = registrar.email_sender or NullEmailSender()
    app.state.dashboard_providers = tuple(registrar.dashboard_providers)
    app.state.user_references = tuple(registrar.user_references)
    app.state.demo_seeds = tuple(registrar.demo_seeds)
    app.state.spreadsheet_imports = dict(registrar.spreadsheet_imports)
    if settings.static_dir is not None:
        mount_spa(app, settings.static_dir, prefix)
    return app


PLATFORM_ROUTERS = (
    routes.router,
    auth_routes.router,
    user_routes.router,
    dashboard_routes.router,
    ops_routes.router,
    ops_logs.router,
    log_files.router,
    log_stream.router,
    monitoring_routes.router,
)


def _platform_jobs(
    settings: PlatformSettings, database: Database, ops: Operations, auth_runtime: AuthRuntime
) -> list[LifespanFactory]:
    jobs = [
        periodic_lifespan(
            JOB_CLEANUP,
            CLEANUP_INTERVAL_SECONDS,
            # The clock is read at run time so tests can replace it.
            lambda _: clean_up(database, settings.auth.session_idle_minutes, auth_runtime.clock),
            OpsLogEvents.CLEANUP_FAILED,
        ),
        periodic_lifespan(
            JOB_MONITOR,
            settings.monitor_interval_seconds,
            monitor_once,
            OpsLogEvents.MONITOR_FAILED,
        ),
    ]
    if ops.backups.available:
        jobs.append(
            periodic_lifespan(
                JOB_BACKUP,
                BACKUP_CHECK_SECONDS,
                lambda _: ops.backups.backup_if_due(),
                OpsLogEvents.BACKUP_FAILED,
            )
        )
    return jobs


def _add_middleware(
    app: FastAPI, settings: PlatformSettings, ops: Operations, body_limits: dict[str, int]
) -> None:
    """Added innermost first: request context, metrics, rate limit, then size limits run."""
    prefix = settings.api_prefix
    is_production = settings.environment == "production"
    app.add_middleware(
        RequestLimitsMiddleware,
        max_body_bytes=settings.max_body_bytes,
        max_url_length=settings.max_url_length,
        body_limits=body_limits,
    )
    if settings.rate_limit_enabled:
        app.add_middleware(
            RateLimitMiddleware,
            limiter=SlidingWindowLimiter(settings.rate_limit_per_minute),
            api_prefix=prefix,
        )
    app.add_middleware(
        MetricsMiddleware,
        metrics=ops.metrics,
        api_prefix=prefix,
        slow_request_ms=settings.slow_request_ms,
        access_log=settings.access_log,
        history=ops.history,
    )
    app.add_middleware(
        RequestContextMiddleware,
        hsts=is_production,
        csp_exempt_paths=() if is_production else (f"{prefix}/docs",),
    )
