import pytest
from pydantic import SecretStr

from app.config import Settings
from app.main import create_app


def test_AUTH_19_app_refuses_to_start_with_a_secret_under_32_bytes(test_settings: Settings):
    settings = test_settings.model_copy(update={"jwt_secret": SecretStr("x" * 31)})

    with pytest.raises(RuntimeError, match="JWT_SECRET"):
        create_app(settings=settings)
