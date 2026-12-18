"""Email module: off by default; queues in the caller's transaction and delivers with retries."""

import ssl
import threading
from collections.abc import Callable
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.modules.email import EMAIL
from app.modules.email.constants import DELIVERY_LEASE_MINUTES
from app.modules.email.delivery import deliver_due
from app.modules.email.models import OutboxEmail
from app.modules.email.sender import OutboxEmailSender
from app.modules.email.settings import EmailSettings
from app.modules.email.transport import SmtpTransport
from app.platform.auth.models import Role
from app.platform.email import EmailMessage, NullEmailSender, compose
from app.platform.modules import ModuleConfigError, resolve_modules
from tests.helpers import FakeClock, add_user, csrf, error_code, login

OUTBOX = "/api/v1/email/outbox"
CATALOG = (EMAIL,)
SMTP_ENV = {
    "EMAIL_SMTP_HOST": "smtp.example.test",
    "EMAIL_FROM_ADDRESS": "app@example.test",
    "EMAIL_POLL_SECONDS": "3600",
}


class FakeTransport:
    def __init__(self, failures: int = 0) -> None:
        self.failures = failures
        self.sent: list[str] = []

    def send(self, email: OutboxEmail) -> None:
        if self.failures:
            self.failures -= 1
            raise ConnectionRefusedError("relay unavailable")
        self.sent.append(email.recipients)


@pytest.fixture
def email_env(monkeypatch: pytest.MonkeyPatch) -> None:
    for key, value in SMTP_ENV.items():
        monkeypatch.setenv(key, value)


@pytest.fixture
def mailer(email_env: None, make_client: Callable[..., TestClient]) -> TestClient:
    client = make_client(catalog=CATALOG, modules=["email"])
    add_user(client, "root", Role.ADMIN)
    login(client, "root")
    return client


def _outbox(client: TestClient) -> list[OutboxEmail]:
    app: Any = client.app
    with app.state.database.session_factory() as session:
        return list(session.scalars(select(OutboxEmail).order_by(OutboxEmail.id)).all())


def _queue_test_email(client: TestClient, to: str = "ops@example.test") -> int:
    response = client.post("/api/v1/email/test", json={"to": to}, headers=csrf(client))
    assert response.status_code == 202, response.text
    return _outbox(client)[-1].id


def test_disabled_module_needs_no_settings_and_has_no_routes(
    make_client: Callable[..., TestClient],
) -> None:
    client = make_client(catalog=CATALOG)
    app: Any = client.app

    assert isinstance(app.state.email, NullEmailSender)
    add_user(client, "root", Role.ADMIN)
    login(client, "root")
    assert client.get(OUTBOX).status_code == 404


def test_incomplete_credentials_fail_startup_without_leaking_the_password(
    email_env: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("EMAIL_SMTP_PASSWORD", "hunter2-secret")

    with pytest.raises(ModuleConfigError, match="EMAIL_SMTP_USERNAME") as raised:
        resolve_modules(["email"], CATALOG)
    assert "hunter2-secret" not in str(raised.value)


def test_admin_test_email_is_queued_not_sent_during_the_request(mailer: TestClient) -> None:
    _queue_test_email(mailer)

    [email] = _outbox(mailer)
    assert (email.status, email.attempts, email.recipients) == ("pending", 0, "ops@example.test")
    assert "root" in email.body_text
    assert email.body_html and "<html>" in email.body_html


def test_test_email_requires_admin_csrf_and_a_valid_address(mailer: TestClient) -> None:
    assert mailer.post("/api/v1/email/test", json={"to": "ops@example.test"}).status_code == 403
    invalid = mailer.post(
        "/api/v1/email/test", json={"to": "ops@example.test\nBcc: x@y.z"}, headers=csrf(mailer)
    )
    assert invalid.status_code == 422

    add_user(mailer, "alice")
    login(mailer, "alice")
    response = mailer.post(
        "/api/v1/email/test", json={"to": "a@example.test"}, headers=csrf(mailer)
    )
    assert error_code(response) == "FORBIDDEN"


def test_competing_worker_waits_for_expiry_and_late_failure_cannot_undo_send(
    mailer: TestClient, clock: FakeClock
) -> None:
    app: Any = mailer.app
    database = app.state.database
    _queue_test_email(mailer)
    clock.advance(seconds=1)
    other = FakeTransport()
    outcomes: list[int] = []

    class StalledTransport:
        def send(self, email: OutboxEmail) -> None:
            outcomes.append(deliver_due(database, other, 2, clock))
            clock.advance(minutes=DELIVERY_LEASE_MINUTES)
            outcomes.append(deliver_due(database, other, 2, clock))
            raise TimeoutError("late failure")

    assert deliver_due(database, StalledTransport(), 2, clock) == 0
    assert outcomes == [0, 1]
    assert other.sent == ["ops@example.test"]
    [email] = _outbox(mailer)
    assert (email.status, email.attempts, email.last_error, email.lease_until) == (
        "sent",
        2,
        None,
        None,
    )


def test_failed_delivery_backs_off_then_gives_up_and_admin_can_retry(
    mailer: TestClient, clock: FakeClock
) -> None:
    app: Any = mailer.app
    database = app.state.database
    email_id = _queue_test_email(mailer)
    clock.advance(seconds=1)
    failing = FakeTransport(failures=2)

    assert deliver_due(database, failing, max_attempts=2, clock=clock) == 0
    [email] = _outbox(mailer)
    assert (email.status, email.attempts) == ("pending", 1)
    assert email.last_error == "ConnectionRefusedError: relay unavailable"
    assert deliver_due(database, failing, max_attempts=2, clock=clock) == 0  # not due yet

    clock.advance(minutes=1)
    deliver_due(database, failing, max_attempts=2, clock=clock)
    assert _outbox(mailer)[0].status == "failed"

    retried = mailer.post(f"{OUTBOX}/{email_id}/retry", headers=csrf(mailer))
    assert retried.json()["data"]["status"] == "pending"
    again = mailer.post(f"{OUTBOX}/{email_id}/retry", headers=csrf(mailer))
    assert error_code(again) == "EMAIL_NOT_FAILED"

    clock.advance(minutes=1)
    working = FakeTransport()
    assert deliver_due(database, working, max_attempts=2, clock=clock) == 1
    assert working.sent == ["ops@example.test"]
    page = mailer.get(OUTBOX, params={"status": "sent"}).json()["data"]
    assert page["total"] == 1
    assert page["items"][0]["lastError"] is None


def test_delivery_stops_between_messages_when_shutting_down(
    mailer: TestClient, clock: FakeClock
) -> None:
    app: Any = mailer.app
    _queue_test_email(mailer, "first@example.test")
    _queue_test_email(mailer, "second@example.test")
    stop = threading.Event()

    class StopAfterFirst(FakeTransport):
        def send(self, email: OutboxEmail) -> None:
            super().send(email)
            stop.set()

    transport = StopAfterFirst()

    assert deliver_due(app.state.database, transport, 2, clock, stop) == 1
    assert transport.sent == ["first@example.test"]
    assert [e.status for e in _outbox(mailer)] == ["sent", "pending"]


def test_queued_email_is_discarded_when_the_change_rolls_back(mailer: TestClient) -> None:
    app: Any = mailer.app
    with app.state.database.session_factory() as session:
        OutboxEmailSender().queue(session, _message())
        session.rollback()

    assert _outbox(mailer) == []


class _FakeSmtp:
    calls: list[tuple[str, Any]] = []

    def __init__(self, host: str, port: int, **kwargs: Any) -> None:
        self.calls.append(("connect", (host, port, sorted(kwargs))))

    def __enter__(self) -> "_FakeSmtp":
        return self

    def __exit__(self, *_: object) -> None:
        self.calls.append(("quit", None))

    def starttls(self, context: ssl.SSLContext) -> None:
        self.calls.append(("starttls", context))

    def login(self, username: str, password: str) -> None:
        self.calls.append(("login", (username, password)))

    def send_message(self, message: Any) -> None:
        self.calls.append(("send", message))

    def noop(self) -> tuple[int, bytes]:
        self.calls.append(("noop", None))
        return 250, b"OK"

    def close(self) -> None:
        self.calls.append(("close", None))


def test_smtp_transport_uses_starttls_with_the_platform_trust_and_logs_in(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _FakeSmtp.calls = []
    monkeypatch.setattr("smtplib.SMTP", _FakeSmtp)
    settings = EmailSettings(
        _env_file=None,
        smtp_host="relay.example.test",
        from_address="app@example.test",
        smtp_username="svc",
        smtp_password="pw",
    )
    context = ssl.create_default_context()
    email = OutboxEmail(
        recipients="a@example.test,b@example.test",
        subject="Hello",
        body_text="Plain",
        body_html="<p>Rich</p>",
    )

    SmtpTransport(settings, context, "Portal").send(email)

    names = [name for name, _ in _FakeSmtp.calls]
    assert names == ["connect", "starttls", "login", "send", "quit"]
    assert _FakeSmtp.calls[0][1][:2] == ("relay.example.test", 587)
    assert _FakeSmtp.calls[1][1] is context
    assert _FakeSmtp.calls[2][1] == ("svc", "pw")
    message = _FakeSmtp.calls[3][1]
    assert message["From"] == "Portal <app@example.test>"
    assert message["To"] == "a@example.test, b@example.test"
    assert [part.get_content_type() for part in message.iter_parts()] == [
        "text/plain",
        "text/html",
    ]


def test_the_mail_server_health_check_connects_without_signing_in(
    email_env: None, make_client: Callable[..., TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    _FakeSmtp.calls = []
    monkeypatch.setattr("smtplib.SMTP", _FakeSmtp)
    monkeypatch.setenv("EMAIL_SMTP_USERNAME", "svc")
    monkeypatch.setenv("EMAIL_SMTP_PASSWORD", "pw")
    client = make_client(catalog=CATALOG, modules=["email"])
    app: Any = client.app

    results = {r.name: r for r in app.state.ops.health.run_due(force=True)}

    assert results["Mail server"].up and not results["Mail server"].critical
    # The startup monitor run may probe too, so only the kinds of calls are compared.
    assert {name for name, _ in _FakeSmtp.calls} == {"connect", "starttls", "noop", "quit"}
    assert "Mail server" not in {
        r.name
        for r in make_client().app.state.ops.health.run_due(force=True)  # type: ignore[attr-defined]
    }


def test_messages_reject_header_injection_and_escape_html() -> None:
    with pytest.raises(ValueError, match="line breaks"):
        EmailMessage(to=("a@example.test",), subject="Hi\r\nBcc: x@example.test", text="t")
    with pytest.raises(ValueError, match="address"):
        EmailMessage(to=("not-an-address",), subject="Hi", text="t")

    text, html = compose(
        "Portal", "<b>Heading</b>", ["Tom & Jerry"], ("Open", "https://x.test/?a=1&b=2")
    )
    assert "<b>Heading</b>" in text
    assert "&lt;b&gt;Heading&lt;/b&gt;" in html
    assert "Tom &amp; Jerry" in html
    assert 'href="https://x.test/?a=1&amp;b=2"' in html


def _message() -> EmailMessage:
    return EmailMessage(to=("a@example.test",), subject="Hi", text="t")
