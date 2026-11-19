"""Standard response envelope shared by every JSON endpoint (see CONTRACT.md)."""

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class ApiModel(BaseModel):
    """Base for API schemas: snake_case in Python, camelCase on the wire."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class SuccessEnvelope[T](ApiModel):
    status: Literal["success"] = "success"
    code: int
    message: str
    data: T


class ErrorDetail(ApiModel):
    loc: list[str | int]
    msg: str
    type: str


class ErrorBody(ApiModel):
    type: str
    title: str
    error_code: str
    details: list[ErrorDetail] | None = None


class ErrorEnvelope(ApiModel):
    status: Literal["error"] = "error"
    code: int
    message: str
    error: ErrorBody
    request_id: str | None = None


def success[T](data: T, message: str, code: int = 200) -> SuccessEnvelope[T]:
    return SuccessEnvelope[T](code=code, message=message, data=data)


def error_payload(
    *,
    code: int,
    message: str,
    error_type: str,
    title: str,
    error_code: str,
    request_id: str | None,
    details: list[ErrorDetail] | None = None,
) -> dict[str, Any]:
    envelope = ErrorEnvelope(
        code=code,
        message=message,
        error=ErrorBody(type=error_type, title=title, error_code=error_code, details=details),
        request_id=request_id,
    )
    return envelope.model_dump(by_alias=True, exclude_none=True)
