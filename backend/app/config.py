from functools import lru_cache

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_BCRYPT_ROUNDS = 12  # bcrypt's own default cost; production keeps it


class Settings(BaseSettings):
    """Settings read from environment variables, or from backend/.env when present."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "postgresql+psycopg://tickets:tickets@localhost:5432/tickets"
    test_database_url: str = "postgresql+psycopg://tickets:tickets@localhost:5433/tickets_test"

    # No default on purpose: the app refuses to start without a real secret (see create_app).
    jwt_secret: SecretStr | None = None
    access_token_minutes: int = 60  # D-05
    # Only the test settings lower this, to keep the suite fast. 4 is bcrypt's minimum.
    bcrypt_rounds: int = Field(default=DEFAULT_BCRYPT_ROUNDS, ge=4, le=31)
    # The one browser origin allowed to call the API (D-48: frontend on a separate origin).
    frontend_origin: str = "http://localhost:5173"


@lru_cache
def get_settings() -> Settings:
    return Settings()
