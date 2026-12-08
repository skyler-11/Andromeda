"""Exception handlers that turn every error into the standard error envelope."""

from collections.abc import Mapping
from http import HTTPStatus
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.platform.constants import ErrorCodes, ErrorMessages, LogEvents
from app.platform.logging import get_logger
from app.platform.middleware import add_response_headers
from app.platform.ops.metrics import route_of
from app.platform.responses import ErrorDetail, error_payload


class AppError(Exception):
    """Raise from services for expected failures with a safe, user-facing message."""

    def __init__(
        self,
        status_code: int,
        message: str,
        error_code: str,
        headers: Mapping[str, str] | None = None,
    ) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message
        self.error_code = error_code
        self.headers = headers


def _request_id(request: Request) -> str | None:
    value: Any = getattr(request.state, "request_id", None)
    return value if isinstance(value, str) else None


def _respond(
    request: Request,
    status_code: int,
    message: str,
    error_type: str,
    error_code: str,
    details: list[ErrorDetail] | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    request_id = _request_id(request)
    response = JSONResponse(
        status_code=status_code,
        content=error_payload(
            code=status_code,
            message=message,
            error_type=error_type,
            title=HTTPStatus(status_code).phrase,
            error_code=error_code,
            request_id=request_id,
            details=details,
        ),
        headers=headers,
    )
    # Unhandled errors bypass the request middleware, so add its headers here too.
    add_response_headers(response.headers, request_id)
    return response


_HTTP_MESSAGES = {404: ErrorMessages.NOT_FOUND, 405: ErrorMessages.METHOD_NOT_ALLOWED}


async def _handle_app_error(request: Request, exc: AppError) -> JSONResponse:
    return _respond(
        request, exc.status_code, exc.message, "AppError", exc.error_code, headers=exc.headers
    )


async def _handle_http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    message = _HTTP_MESSAGES.get(exc.status_code, HTTPStatus(exc.status_code).phrase)
    return _respond(
        request, exc.status_code, message, "HTTPError", ErrorCodes.HTTP, headers=exc.headers
    )


async def _handle_validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:
    # Input values are deliberately omitted so secrets or personal data are never echoed back.
    details = [
        ErrorDetail(loc=list(err.get("loc", ())), msg=str(err.get("msg", "")), type=err["type"])
        for err in exc.errors()
    ]
    return _respond(
        request, 422, ErrorMessages.VALIDATION, "ValidationError", ErrorCodes.VALIDATION, details
    )


async def _handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
    get_logger().exception(LogEvents.UNHANDLED_ERROR, path=request.url.path)
    ops = getattr(request.app.state, "ops", None)
    if ops is not None:
        ops.metrics.record_error(
            getattr(request.state, "request_id", None),
            request.method,
            route_of(request.scope),
            type(exc).__name__,
        )
    return _respond(request, 500, ErrorMessages.INTERNAL, "InternalError", ErrorCodes.INTERNAL)


def register_error_handlers(app: FastAPI) -> None:
    app.exception_handler(AppError)(_handle_app_error)
    app.exception_handler(StarletteHTTPException)(_handle_http_error)
    app.exception_handler(RequestValidationError)(_handle_validation_error)
    app.exception_handler(Exception)(_handle_unexpected_error)
