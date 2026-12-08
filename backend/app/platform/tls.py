"""TLS trust for outbound connections, from APP_CA_BUNDLE and APP_TLS_VERIFY.

Integrations (SSO, mail, webhooks, directory) take their verification from here so that a
corporate CA in certs/ is honored everywhere and verification is never silently disabled.
"""

import ssl

from app.platform.settings import PlatformSettings


def verify_option(settings: PlatformSettings) -> bool | str:
    """Value for an HTTP client's ``verify`` argument: a CA bundle path, True or False."""
    if not settings.tls_verify:
        return False
    if settings.ca_bundle is not None:
        return str(settings.ca_bundle)
    return True


def ssl_context(settings: PlatformSettings) -> ssl.SSLContext:
    """SSL context for clients that take one, such as smtplib or LDAP libraries."""
    if not settings.tls_verify:
        context = ssl.create_default_context()
        context.check_hostname = False
        context.verify_mode = ssl.CERT_NONE
        return context
    cafile = str(settings.ca_bundle) if settings.ca_bundle is not None else None
    return ssl.create_default_context(cafile=cafile)
