from functools import lru_cache

import bcrypt

from app.domain.users import fits_bcrypt


def hash_password(password: str, rounds: int) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=rounds)).decode()


@lru_cache
def dummy_password_hash(rounds: int) -> str:
    """D-65: stands in for the hash of an unknown user, so login does the same work."""
    return hash_password("no user has this password", rounds)


def verify_password(password: str, password_hash: str) -> bool:
    # D-50: no stored password is longer than 72 bytes, so a longer one can never match.
    try:
        if not fits_bcrypt(password):
            return False
    except UnicodeEncodeError:
        return False  # D-68: a lone surrogate has no bytes, so it matches nothing
    return bcrypt.checkpw(password.encode(), password_hash.encode())
