"""Send a JSON body with one field as a raw JSON number literal (e.g. 1e2), exactly as written."""

import json

PLACEHOLDER = "__raw_json_number__"

# D-38: money travels as a decimal string, so each of these JSON numbers must be rejected.
PRICES_AS_JSON_NUMBERS = ["10.5", "10", "1e2"]


def body_with_raw_number(body: dict, field: str, literal: str) -> bytes:
    text = json.dumps({**body, field: PLACEHOLDER})
    return text.replace(f'"{PLACEHOLDER}"', literal).encode()
