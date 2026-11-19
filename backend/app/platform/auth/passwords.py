"""Argon2 password hashing. No plaintext or reversible password storage exists."""

from functools import cache

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

# Library defaults follow the RFC 9106 recommendations; tests swap in a cheaper hasher.
hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return hasher.verify(password_hash, password)
    except (VerificationError, InvalidHashError):
        return False


def needs_rehash(password_hash: str) -> bool:
    return hasher.check_needs_rehash(password_hash)


@cache
def _dummy_hash() -> str:
    return hasher.hash("timing-equalizer")


def burn_verification(password: str) -> None:
    """Spend the same time as a real check so unknown usernames are not revealed by timing."""
    verify_password(_dummy_hash(), password)
