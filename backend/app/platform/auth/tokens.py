"""Access JWTs, opaque refresh tokens and session-bound CSRF tokens."""

import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta

import jwt

_ALGORITHM = "HS256"
_ACCESS_TYPE = "access"


class TokenInvalid(Exception):
    pass


class TokenExpired(Exception):
    pass


@dataclass(frozen=True)
class AccessClaims:
    user_id: int
    session_id: str


def new_session_id() -> str:
    return secrets.token_hex(16)


def encode_access(secret: str, user_id: int, session_id: str, now: datetime, ttl: timedelta) -> str:
    claims = {
        "sub": str(user_id),
        "sid": session_id,
        "typ": _ACCESS_TYPE,
        "iat": int(now.timestamp()),
        "exp": int((now + ttl).timestamp()),
    }
    return jwt.encode(claims, secret, algorithm=_ALGORITHM)


def decode_access(secret: str, token: str, now: datetime) -> AccessClaims:
    """Verify signature and shape; expiry is checked against the caller's clock."""
    try:
        claims = jwt.decode(
            token,
            secret,
            algorithms=[_ALGORITHM],
            options={"verify_exp": False, "verify_iat": False, "require": ["sub", "sid", "exp"]},
        )
    except jwt.InvalidTokenError:
        raise TokenInvalid from None
    subject, session_id, expires = claims.get("sub"), claims.get("sid"), claims.get("exp")
    if (
        claims.get("typ") != _ACCESS_TYPE
        or not isinstance(subject, str)
        or not subject.isdigit()
        or not isinstance(session_id, str)
        or not isinstance(expires, int)
    ):
        raise TokenInvalid
    if now.timestamp() >= expires:
        raise TokenExpired
    return AccessClaims(user_id=int(subject), session_id=session_id)


def new_refresh_token(session_id: str) -> str:
    # The session ID prefix allows a primary-key lookup; only the hash is stored.
    return f"{session_id}.{secrets.token_urlsafe(32)}"


def refresh_session_id(token: str) -> str | None:
    session_id, separator, secret_part = token.partition(".")
    if not separator or not secret_part or len(session_id) != 32:
        return None
    return session_id


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def tokens_match(expected_hash: str | None, token: str) -> bool:
    return expected_hash is not None and hmac.compare_digest(expected_hash, hash_token(token))


def csrf_token(secret: str, session_id: str) -> str:
    """Derived from the session, so an attacker cannot plant a working CSRF cookie."""
    return hmac.new(secret.encode(), f"csrf:{session_id}".encode(), hashlib.sha256).hexdigest()


def session_handle(session_id: str) -> str:
    """The public name of a session in session lists; the internal ID never leaves the server."""
    return hashlib.sha256(f"session:{session_id}".encode()).hexdigest()[:20]
