"""Stricter rate limits for authentication endpoints, on top of the general API limit."""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

from fastapi import Request

from app.platform.constants import ErrorCodes, ErrorMessages
from app.platform.errors import AppError
from app.platform.rate_limit import (
    SlidingWindowLimiter,
    client_key,
    normalize_ip,
    rate_limit_headers,
)
from app.platform.settings import PlatformSettings

Bucket = Literal["login_client", "login_user", "sensitive", "telemetry"]


@dataclass
class AuthRateLimits:
    login_client: SlidingWindowLimiter
    login_user: SlidingWindowLimiter
    sensitive: SlidingWindowLimiter
    # Browser error and Web Vitals reports: separate, so they never use up password changes.
    telemetry: SlidingWindowLimiter

    @classmethod
    def from_settings(cls, settings: PlatformSettings) -> "AuthRateLimits | None":
        if not settings.rate_limit_enabled:
            return None
        auth = settings.auth
        return cls(
            login_client=SlidingWindowLimiter(auth.login_rate_per_minute),
            login_user=SlidingWindowLimiter(auth.login_user_rate_per_minute),
            sensitive=SlidingWindowLimiter(auth.sensitive_rate_per_minute),
            telemetry=SlidingWindowLimiter(settings.telemetry_rate_per_minute),
        )


def client_ip(request: Request) -> str:
    return normalize_ip(request.client.host if request.client else None)


def enforce(request: Request, bucket: Bucket, key: str) -> None:
    """Raise 429 with Retry-After when `key` has used up `bucket`'s allowance."""
    limits: AuthRateLimits | None = request.app.state.auth_limits
    if limits is None:
        return
    decision = getattr(limits, bucket).hit(key)
    if not decision.allowed:
        raise AppError(
            429,
            ErrorMessages.RATE_LIMITED,
            ErrorCodes.RATE_LIMITED,
            headers=rate_limit_headers(decision),
        )


def limit_by_client(bucket: Bucket) -> Callable[[Request], None]:
    """Dependency factory: limit a route per client address."""

    def dependency(request: Request) -> None:
        enforce(request, bucket, f"{bucket}:{client_key(client_ip(request))}")

    return dependency
