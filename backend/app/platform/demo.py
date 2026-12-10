"""Synthetic demo accounts, and the hook features use to add their own sample data.

`python -m app.manage seed-demo` creates the accounts below (made-up names, example.com addresses)
and then runs every seeder registered through `Registrar.add_demo_seeder`, all in one transaction.
Seeding is idempotent: existing accounts are left alone, and seeders must skip what they added
before. The command refuses to run in production.
"""

from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from datetime import datetime

from fastapi import FastAPI
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.platform.auth.models import Role, User
from app.platform.auth.passwords import hash_password
from app.platform.constants import DemoText

DEMO_EMAIL_DOMAIN = "example.com"


@dataclass(frozen=True)
class DemoAccount:
    username: str
    display_name: str
    role: Role
    is_active: bool = True
    must_change_password: bool = False

    @property
    def email(self) -> str:
        return f"{self.username}@{DEMO_EMAIL_DOMAIN}"


# Deliberately fictional; one of each state the user management pages show.
DEMO_ACCOUNTS: tuple[DemoAccount, ...] = (
    DemoAccount("demo.admin", "Avery Admin", Role.ADMIN),
    DemoAccount("demo.reviewer", "Morgan Reviewer", Role.ADMIN),
    DemoAccount("demo.riley", "Riley Sample", Role.USER),
    DemoAccount("demo.casey", "Casey Sample", Role.USER),
    DemoAccount("demo.jordan", "Jordan Sample", Role.USER),
    DemoAccount("demo.newcomer", "Taylor Newcomer", Role.USER, must_change_password=True),
    DemoAccount("demo.former", "Quinn Former", Role.USER, is_active=False),
)


@dataclass(frozen=True)
class DemoContext:
    """What a seeder receives. It must only add to `session`; the caller commits once."""

    session: Session
    # Every demo account present after the account step (new or from an earlier run).
    accounts: tuple[User, ...]
    now: datetime

    def by_role(self, *roles: Role, active_only: bool = True) -> list[User]:
        wanted = {role.value for role in roles}
        return [
            user
            for user in self.accounts
            if user.role in wanted and (user.is_active or not active_only)
        ]


# Returns a one-line summary for the operator, e.g. "added 8 sample requests".
DemoSeeder = Callable[[DemoContext], str]


@dataclass(frozen=True)
class DemoSeed:
    # Shown in the command's report and in errors, e.g. "requests".
    name: str
    seeder: DemoSeeder


class DemoSeedError(RuntimeError):
    """A registered seeder failed; nothing from the run was committed."""

    def __init__(self, name: str, cause: Exception) -> None:
        super().__init__(DemoText.SEED_FAILED.format(kind=type(cause).__name__, detail=cause))
        self.name = name


@dataclass
class DemoReport:
    created: list[DemoAccount] = field(default_factory=list)
    existing: list[str] = field(default_factory=list)
    seeded: list[tuple[str, str]] = field(default_factory=list)


def seed_demo(
    session: Session,
    password: str,
    seeds: Sequence[DemoSeed],
    now: datetime,
    accounts: Sequence[DemoAccount] = DEMO_ACCOUNTS,
) -> DemoReport:
    """Add missing demo accounts, then run each seeder. The caller commits or rolls back."""
    report = DemoReport()
    usernames = [account.username for account in accounts]
    existing = set(session.scalars(select(User.username).where(User.username.in_(usernames))))
    for account in accounts:
        if account.username in existing:
            report.existing.append(account.username)
            continue
        session.add(
            User(
                username=account.username,
                display_name=account.display_name,
                email=account.email,
                password_hash=hash_password(password),
                role=account.role.value,
                is_active=account.is_active,
                must_change_password=account.must_change_password,
                created_at=now,
                updated_at=now,
            )
        )
        report.created.append(account)
    session.flush()

    present = tuple(
        session.scalars(
            select(User)
            .where(User.username.in_(usernames), User.deleted_at.is_(None))
            .order_by(User.id)
        )
    )
    context = DemoContext(session=session, accounts=present, now=now)
    for seed in seeds:
        try:
            report.seeded.append((seed.name, seed.seeder(context)))
            session.flush()
        except Exception as exc:
            raise DemoSeedError(seed.name, exc) from exc
    return report


def get_demo_seeds(app: FastAPI) -> tuple[DemoSeed, ...]:
    seeds: tuple[DemoSeed, ...] = app.state.demo_seeds
    return seeds
