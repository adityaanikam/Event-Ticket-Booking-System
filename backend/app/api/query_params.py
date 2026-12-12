from collections.abc import Callable
from typing import Annotated

from fastapi import Depends, Request
from fastapi.exceptions import RequestValidationError

from app.api.security import get_current_user
from app.repositories.models import User


def only_query_parameters(*allowed: str) -> Callable[[Request], None]:
    """A dependency that rejects any query parameter not in `allowed` (D-52, API-06, EVT-40).

    FastAPI ignores unknown query parameters by default, so a typo such as `?catgory=` would
    silently return unfiltered results instead of telling the client.
    """

    # Depends on the caller first, so a missing or bad token answers 401 before this 422
    # (AUTH-12). FastAPI caches get_current_user per request, so it still runs once.
    def reject_unknown(
        request: Request, _user: Annotated[User, Depends(get_current_user)]
    ) -> None:
        unknown = sorted(set(request.query_params) - set(allowed))
        if unknown:
            raise RequestValidationError(
                [
                    {"loc": ("query", name), "msg": "Unknown query parameter", "type": "extra"}
                    for name in unknown
                ]
            )

    return reject_unknown
