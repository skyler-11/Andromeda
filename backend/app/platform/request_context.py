"""Facts about the current request that code outside the route needs, such as audit records."""

from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field


@dataclass
class RequestUser:
    """Who is signed in, once authentication has run.

    Mutable and shared: the threadpool copies the context, not this object, so the user set by the
    authentication dependency is seen by the middleware's log lines afterwards.
    """

    user_id: int | None = None
    username: str | None = None


@dataclass(frozen=True)
class RequestContext:
    request_id: str | None = None
    client_ip: str | None = None
    user: RequestUser = field(default_factory=RequestUser)


_EMPTY = RequestContext()
_current: ContextVar[RequestContext | None] = ContextVar("request_context", default=None)


def current_request() -> RequestContext:
    """The active request's context, or an empty one outside a request (CLI, background jobs)."""
    return _current.get() or _EMPTY


def set_request_user(user_id: int, username: str) -> None:
    """Records the signed-in user on the active request; does nothing outside a request."""
    context = _current.get()
    if context is not None:
        context.user.user_id = user_id
        context.user.username = username


@contextmanager
def bound_request(context: RequestContext) -> Iterator[None]:
    token = _current.set(context)
    try:
        yield
    finally:
        _current.reset(token)
