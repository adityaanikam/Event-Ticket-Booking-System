from collections.abc import Callable

from fastapi import Request
from fastapi.exceptions import RequestValidationError


def only_query_parameters(*allowed: str) -> Callable[[Request], None]:
    """A dependency that rejects any query parameter not in `allowed` (D-52, API-06, EVT-40).

    FastAPI ignores unknown query parameters by default, so a typo such as `?catgory=` would
    silently return unfiltered results instead of telling the client.
    """

    def reject_unknown(request: Request) -> None:
        unknown = sorted(set(request.query_params) - set(allowed))
        if unknown:
            raise RequestValidationError(
                [
                    {"loc": ("query", name), "msg": "Unknown query parameter", "type": "extra"}
                    for name in unknown
                ]
            )

    return reject_unknown
