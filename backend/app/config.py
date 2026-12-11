from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Settings read from environment variables, or from backend/.env when present."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    database_url: str = "postgresql+psycopg://tickets:tickets@localhost:5432/tickets"
    test_database_url: str = "postgresql+psycopg://tickets:tickets@localhost:5433/tickets_test"


@lru_cache
def get_settings() -> Settings:
    return Settings()
