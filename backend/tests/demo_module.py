"""A throwaway module used only to exercise module registration in tests."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.platform.modules import ModuleSpec, Registrar
from app.platform.responses import SuccessEnvelope, success

events: list[str] = []


class DemoSettings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="DEMO_")

    port: int
    secret: str


router = APIRouter()


@router.get("/demo/square")
def square(value: int) -> SuccessEnvelope[int]:
    return success(value * value, "OK")


@router.get("/demo/boom")
def boom() -> SuccessEnvelope[int]:
    raise RuntimeError("internal detail that must not leak")


@asynccontextmanager
async def demo_lifespan(app: FastAPI) -> AsyncIterator[None]:
    events.append("start")
    yield
    events.append("stop")


def register(registrar: Registrar, settings: DemoSettings) -> None:
    events.append(f"register:{settings.port}")
    registrar.include_router(router)
    registrar.add_lifespan(demo_lifespan)


DEMO = ModuleSpec(name="demo", register=register, settings_cls=DemoSettings)
NEEDS_DEMO = ModuleSpec(
    name="needs-demo", register=lambda registrar, settings: None, requires=("demo",)
)
