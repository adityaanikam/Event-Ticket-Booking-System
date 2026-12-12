import bcrypt

from app.domain.users import fits_bcrypt


def hash_password(password: str, rounds: int) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=rounds)).decode()


def verify_password(password: str, password_hash: str) -> bool:
    # D-50: no stored password is longer than 72 bytes, so a longer one can never match.
    if not fits_bcrypt(password):
        return False
    return bcrypt.checkpw(password.encode(), password_hash.encode())
