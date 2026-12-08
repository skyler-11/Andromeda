"""Platform routes: liveness, readiness and public application metadata."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Request

from app.platform.auth.constants import CSRF_HEADER
from app.platform.auth.password_links import links_available
from app.platform.constants import ErrorCodes, Messages
from app.platform.database import Database, get_database
from app.platform.errors import AppError
from app.platform.ops.schemas import MaintenanceInfo
from app.platform.ops.state import get_maintenance
from app.platform.responses import ApiModel, ErrorEnvelope, SuccessEnvelope, success
from app.platform.version import PLATFORM_VERSION

router = APIRouter()


class LiveData(ApiModel):
    status: Literal["up"] = "up"


class ReadyData(ApiModel):
    status: Literal["up"] = "up"
    checks: dict[str, Literal["up"]]


class AuthMeta(ApiModel):
    csrf_cookie: str
    csrf_header: str


class AppMeta(ApiModel):
    name: str
    short_name: str
    version: str
    platform_version: str
    modules: list[str]
    auth: AuthMeta
    # True when administrators can email one-time set-password links.
    password_links: bool
    # When enabled, only ADMIN and SUPER_ADMIN can use the app; others see `message`.
    maintenance: MaintenanceInfo


@router.get("/health/live", tags=["platform"])
async def live() -> SuccessEnvelope[LiveData]:
    return success(LiveData(), Messages.LIVE)


@router.get(
    "/health/ready",
    tags=["platform"],
    responses={503: {"model": ErrorEnvelope}},
)
def ready(database: Annotated[Database, Depends(get_database)]) -> SuccessEnvelope[ReadyData]:
    # Sync route: FastAPI runs it in the threadpool, keeping the DB call off the event loop.
    if not database.ping():
        raise AppError(503, Messages.NOT_READY, ErrorCodes.NOT_READY)
    return success(ReadyData(checks={"database": "up"}), Messages.READY)


@router.get("/meta", tags=["platform"])
def meta(request: Request) -> SuccessEnvelope[AppMeta]:
    # Sync: the first maintenance lookup reads the database.
    settings = request.app.state.settings
    return success(
        AppMeta(
            name=settings.name,
            short_name=settings.short_name,
            version=request.app.state.app_version,
            platform_version=PLATFORM_VERSION,
            modules=list(request.app.state.enabled_modules),
            auth=AuthMeta(csrf_cookie=request.app.state.auth.cookies.csrf, csrf_header=CSRF_HEADER),
            password_links=links_available(request.app.state.email, settings.public_url),
            maintenance=MaintenanceInfo.of(get_maintenance(request).status()),
        ),
        Messages.META,
    )
