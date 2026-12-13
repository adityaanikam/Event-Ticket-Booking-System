from app.config import Settings


def test_API_08_env_file_in_the_current_folder_is_not_loaded(tmp_path, monkeypatch):
    (tmp_path / ".env").write_text("ACCESS_TOKEN_MINUTES=7\n", encoding="utf-8")
    monkeypatch.delenv("ACCESS_TOKEN_MINUTES", raising=False)
    monkeypatch.chdir(tmp_path)

    settings = Settings()

    assert settings.access_token_minutes != 7
