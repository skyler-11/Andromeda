"""Sample requests for `python -m app.manage seed-demo`, registered in `__init__.py`.

Written straight to the table (no audit events or emails), but within the feature's rules: users
request, administrators decide on other people's requests only, and rejections give a reason.
"""

from dataclasses import dataclass
from datetime import timedelta

from sqlalchemy import select

from app.features.requests.constants import RequestCategory, RequestDemoText, RequestStatus
from app.features.requests.models import Request
from app.features.requests.service import REVIEWER_ROLE
from app.platform.auth.models import ROLE_RANK, Role, User
from app.platform.demo import DemoContext


@dataclass(frozen=True)
class _Sample:
    title: str
    details: str
    category: RequestCategory
    status: RequestStatus
    days_ago: int
    note: str | None = None
    # A pending request from a reviewer shows that nobody decides on their own request.
    from_reviewer: bool = False


_P, _A, _R, _C = (
    RequestStatus.PENDING,
    RequestStatus.APPROVED,
    RequestStatus.REJECTED,
    RequestStatus.CANCELLED,
)
_EQUIPMENT, _ACCESS, _TRAINING, _OTHER = (
    RequestCategory.EQUIPMENT,
    RequestCategory.ACCESS,
    RequestCategory.TRAINING,
    RequestCategory.OTHER,
)

SAMPLES: tuple[_Sample, ...] = (
    _Sample("Second monitor", "For side-by-side spreadsheets", _EQUIPMENT, _P, 1),
    _Sample("Access to the reports folder", "Needed for month-end", _ACCESS, _P, 2),
    _Sample("Ergonomic keyboard", "Wrist strain with the current one", _EQUIPMENT, _P, 3),
    _Sample("Spreadsheet course", "Two-day advanced course", _TRAINING, _P, 4, from_reviewer=True),
    _Sample("Laptop replacement", "Battery lasts under an hour", _EQUIPMENT, _A, 12, "Approved"),
    _Sample("Project tool licence", "For the planning team", _ACCESS, _A, 9),
    _Sample("Conference ticket", "Three-day event abroad", _TRAINING, _R, 15, "No budget left"),
    _Sample("Standing desk", "Office move next quarter", _EQUIPMENT, _R, 7, "Wait for the move"),
    _Sample("Parking permit", "Found another way to commute", _OTHER, _C, 5),
)


def _is_reviewer(user: User) -> bool:
    return ROLE_RANK[Role(user.role)] >= ROLE_RANK[REVIEWER_ROLE]


def _decider(reviewers: list[User], requester: User, turn: int) -> User | None:
    others = [user for user in reviewers if user.id != requester.id]
    return others[turn % len(others)] if others else None


def seed_requests(context: DemoContext) -> str:
    people = context.by_role(*Role)
    reviewers = [user for user in people if _is_reviewer(user)]
    requesters = [user for user in people if not _is_reviewer(user)]
    if not requesters or not reviewers:
        return RequestDemoText.SKIPPED
    # A sample counts as present if any demo account has a request with its title, so reruns
    # add nothing even if the set of accounts changed in between.
    existing = set(
        context.session.scalars(
            select(Request.title).where(Request.requester_id.in_([user.id for user in people]))
        )
    )
    added = 0
    for turn, sample in enumerate(SAMPLES):
        if sample.title in existing:
            continue
        requester = reviewers[0] if sample.from_reviewer else requesters[turn % len(requesters)]
        request = _build(context, sample, requester, _decider(reviewers, requester, turn))
        if request is not None:
            context.session.add(request)
            added += 1
    return RequestDemoText.SUMMARY.format(added=added, kept=len(SAMPLES) - added)


def _build(
    context: DemoContext, sample: _Sample, requester: User, decider: User | None
) -> Request | None:
    created = context.now - timedelta(days=sample.days_ago)
    request = Request(
        title=sample.title,
        details=sample.details,
        category=sample.category.value,
        status=sample.status.value,
        requester_id=requester.id,
        created_at=created,
        updated_at=created,
    )
    if sample.status in (RequestStatus.APPROVED, RequestStatus.REJECTED):
        if decider is None:
            return None
        decided = created + timedelta(days=1)
        request.decided_by_id = decider.id
        request.decided_by_name = decider.display_name
        request.decision_note = sample.note
        request.decided_at = decided
        request.updated_at = decided
    elif sample.status is RequestStatus.CANCELLED:
        request.updated_at = created + timedelta(hours=2)
    return request
