"""App-specific business features. Each app registers its own here.

`requests` is an example; delete it with the steps in app/features/requests/README.md.
"""

from app.features import requests
from app.platform.modules import Registrar


def register_features(registrar: Registrar) -> None:
    """Register this app's features, e.g. `orders.register(registrar)`."""
    requests.register(registrar)
