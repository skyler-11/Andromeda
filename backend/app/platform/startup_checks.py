"""Startup checks that refuse unsafe production configuration (fail closed).

Each check names the setting to fix. They run once in create_app, before any route is served;
the Windows deploy scripts show the message as "CONFIGURATION REFUSED".
"""

from sqlalchemy.engine import make_url

from app.platform.constants import SettingsErrors
from app.platform.settings import PlatformSettings


class UnsafeConfigurationError(RuntimeError):
    pass


def production_problems(settings: PlatformSettings) -> list[str]:
    if settings.environment != "production":
        return []
    problems: list[str] = []
    if not settings.auth.cookie_secure:
        problems.append(SettingsErrors.COOKIE_NOT_SECURE)
    if not settings.rate_limit_enabled:
        problems.append(SettingsErrors.RATE_LIMIT_OFF)
    if settings.auth.lockout_threshold == 0:
        problems.append(SettingsErrors.LOCKOUT_OFF)
    url = make_url(settings.database_url)
    if url.get_backend_name() == "sqlite" and url.database in (None, "", ":memory:"):
        problems.append(SettingsErrors.MEMORY_DATABASE)
    if settings.public_url is not None and not settings.public_url.startswith("https://"):
        problems.append(SettingsErrors.PUBLIC_URL_HTTP)
    return problems


def check_production_settings(settings: PlatformSettings) -> None:
    problems = production_problems(settings)
    if problems:
        raise UnsafeConfigurationError(
            SettingsErrors.REFUSED.format(problems="\n  - ".join(problems))
        )
