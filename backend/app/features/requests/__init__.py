"""Requests: an example feature showing where an app's own business code goes.

Delete it when starting a real app; see README.md in this folder for the steps.
"""

from app.features.requests.constants import DEMO_SEED, USER_REFERENCE
from app.features.requests.dashboard import request_cards
from app.features.requests.demo import seed_requests
from app.features.requests.importer import REQUEST_IMPORT
from app.features.requests.repository import refers_to_user
from app.features.requests.routes import router
from app.platform.modules import Registrar


def register(registrar: Registrar) -> None:
    registrar.include_router(router)
    registrar.add_dashboard_cards(request_cards)
    # Requests point at auth_users, so deleting an account with requests anonymises it instead.
    registrar.add_user_reference(USER_REFERENCE, refers_to_user)
    registrar.add_demo_seeder(DEMO_SEED, seed_requests)
    # Offered only when the spreadsheet_import module is enabled.
    registrar.add_spreadsheet_import(REQUEST_IMPORT)
