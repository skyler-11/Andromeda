"""App-specific business features. Empty in the template; each app registers its routers here."""

from app.platform.modules import Registrar


def register_features(registrar: Registrar) -> None:
    """Register this app's feature routers, e.g. `registrar.include_router(orders.router)`."""
