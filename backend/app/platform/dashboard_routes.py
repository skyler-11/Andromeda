"""GET /dashboard: the signed-in user's home page cards."""

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.platform.auth.dashboard_cards import account_cards
from app.platform.auth.dependencies import CurrentUser
from app.platform.constants import Messages
from app.platform.dashboard import CardProvider, DashboardContext, DashboardData
from app.platform.database import get_session
from app.platform.responses import ErrorEnvelope, SuccessEnvelope, success

router = APIRouter(tags=["platform"])


@router.get("/dashboard", responses={401: {"model": ErrorEnvelope}, 403: {"model": ErrorEnvelope}})
def dashboard(
    request: Request,
    user: CurrentUser,
    session: Annotated[Session, Depends(get_session)],
) -> SuccessEnvelope[DashboardData]:
    state: Any = request.app.state
    context = DashboardContext(session=session, user=user, now=state.auth.clock())
    providers: list[CardProvider] = [account_cards, *state.dashboard_providers]
    cards = [card for provider in providers for card in provider(context)]
    return success(DashboardData(cards=cards), Messages.DASHBOARD)
