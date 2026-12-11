class EmailTakenError(Exception):
    """Another user is already registered with this email (case-insensitive)."""


class InvalidCredentialsError(Exception):
    """The email is unknown or the password does not match. Callers must not say which."""
