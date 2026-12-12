"""EVT-14: maximum lengths of the event text fields, shared by the create and update tests."""

import pytest

MAX_LENGTHS = {"event_code": 20, "name": 200, "venue": 200, "category": 50}


def text_of_length(field: str, length: int) -> str:
    # Already in stored form (codes upper-cased, categories lower-cased), so a test can
    # compare the response with what it sent.
    return ("C" if field == "event_code" else "c") * length


FIELDS = [pytest.param(field, id=field) for field in MAX_LENGTHS]
