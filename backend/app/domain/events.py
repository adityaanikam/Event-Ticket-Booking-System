def normalise_event_code(code: str) -> str:
    """D-18: codes compare case-insensitively, so they are stored trimmed and upper-cased."""
    return code.strip().upper()


def normalise_category(category: str) -> str:
    """D-17: categories are free text, stored trimmed and lower-cased."""
    return category.strip().lower()
