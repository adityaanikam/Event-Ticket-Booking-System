# D-02: length is the only password rule.
MIN_PASSWORD_LENGTH = 8

# D-50: bcrypt only reads the first 72 bytes, so a longer password is refused, not truncated.
MAX_PASSWORD_BYTES = 72


def fits_bcrypt(password: str) -> bool:
    return len(password.encode("utf-8")) <= MAX_PASSWORD_BYTES
