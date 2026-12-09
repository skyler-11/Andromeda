"""Home dashboard cards: reviewers see what waits for them; everyone sees their open requests."""

from app.features.requests.constants import RequestCardText, RequestStatus
from app.features.requests.repository import RequestRepository
from app.features.requests.service import is_reviewer
from app.platform.dashboard import DashboardCard, DashboardContext


def request_cards(context: DashboardContext) -> list[DashboardCard]:
    repo = RequestRepository(context.session)
    cards = []
    if is_reviewer(context.user):
        # Only requests this reviewer can decide: their own wait for someone else.
        waiting = repo.count(RequestStatus.PENDING, exclude_requester_id=context.user.user_id)
        cards.append(
            DashboardCard(
                key="requests_pending_review",
                label=RequestCardText.PENDING_REVIEW,
                value=waiting,
                tone="warning" if waiting else "neutral",
                description=RequestCardText.PENDING_REVIEW_HINT,
                href="/requests?scope=all&status=pending",
            )
        )
    mine = repo.count(RequestStatus.PENDING, requester_id=context.user.user_id)
    cards.append(
        DashboardCard(
            key="requests_mine_open",
            label=RequestCardText.MY_OPEN,
            value=mine,
            tone="info" if mine else "neutral",
            description=RequestCardText.MY_OPEN_HINT,
            href="/requests",
        )
    )
    return cards
