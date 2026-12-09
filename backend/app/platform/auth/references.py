"""Checks that tell account deletion whether other records still refer to a user.

The platform cannot know which app tables point at `auth_users`, so modules and features register
a check through `Registrar.add_user_reference`. When any check reports data, deleting the account
anonymises it instead of removing the row, so those records keep a valid reference.
"""

from collections.abc import Callable, Sequence
from dataclasses import dataclass

from fastapi import Request
from sqlalchemy.orm import Session

# Called inside the deleting transaction with the account ID; return True if any record refers
# to it. Keep it to one cheap, indexed EXISTS-style query.
UserReferenceCheck = Callable[[Session, int], bool]


@dataclass(frozen=True)
class UserReference:
    # Recorded in the audit event when it prevents a hard delete, e.g. "requests".
    name: str
    check: UserReferenceCheck


def referencing(references: Sequence[UserReference], session: Session, user_id: int) -> list[str]:
    """Names of the registered references that report data for the account."""
    return [reference.name for reference in references if reference.check(session, user_id)]


def get_user_references(request: Request) -> tuple[UserReference, ...]:
    references: tuple[UserReference, ...] = request.app.state.user_references
    return references
