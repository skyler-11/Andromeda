"""Session cookies. Access and refresh are HttpOnly; the CSRF cookie is readable by the SPA."""

from fastapi import Response

from app.platform.auth.service import AuthRuntime, SessionTokens


def set_session_cookies(response: Response, runtime: AuthRuntime, tokens: SessionTokens) -> None:
    settings = runtime.settings
    # Cookies outlive the access token so an expired token is still sent and can be refreshed.
    max_age = int(runtime.session_lifetime.total_seconds())
    for name, value, http_only in (
        (runtime.cookies.access, tokens.access, True),
        (runtime.cookies.refresh, tokens.refresh, True),
        (runtime.cookies.csrf, tokens.csrf, False),
    ):
        response.set_cookie(
            name,
            value,
            max_age=max_age,
            path=settings.cookie_path,
            secure=settings.cookie_secure,
            httponly=http_only,
            samesite=settings.cookie_samesite,
        )


def clear_session_cookies(response: Response, runtime: AuthRuntime) -> None:
    settings = runtime.settings
    for name, http_only in (
        (runtime.cookies.access, True),
        (runtime.cookies.refresh, True),
        (runtime.cookies.csrf, False),
    ):
        response.delete_cookie(
            name,
            path=settings.cookie_path,
            secure=settings.cookie_secure,
            httponly=http_only,
            samesite=settings.cookie_samesite,
        )
