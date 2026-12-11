from datetime import UTC, date, datetime, time, timedelta


def normalise_event_code(code: str) -> str:
    """D-18: codes compare case-insensitively, so they are stored trimmed and upper-cased."""
    return code.strip().upper()


def normalise_category(category: str) -> str:
    """D-17: categories are free text, stored trimmed and lower-cased."""
    return category.strip().lower()


def start_of_utc_day(day: date) -> datetime:
    """D-16: date filters are whole days in UTC; `date_from` starts at 00:00 UTC."""
    return datetime.combine(day, time.min, tzinfo=UTC)


def end_of_utc_day(day: date) -> datetime:
    """D-16: `date_to` is inclusive, so the range ends (exclusive) at 00:00 UTC the next day."""
    return start_of_utc_day(day + timedelta(days=1))
