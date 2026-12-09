"""Requests: an example feature showing where an app's own business code goes.

Delete it when starting a real app; see README.md in this folder for the steps.
"""

from app.features.requests.dashboard import request_cards
from app.features.requests.routes import router
from app.platform.modules import Registrar


def register(registrar: Registrar) -> None:
    registrar.include_router(router)
    registrar.add_dashboard_cards(request_cards)
