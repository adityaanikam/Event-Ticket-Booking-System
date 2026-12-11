class EmailTakenError(Exception):
    """Another user is already registered with this email (case-insensitive)."""
