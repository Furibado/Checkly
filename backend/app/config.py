from pathlib import Path
from typing import Annotated

from pydantic import Field, PostgresDsn, Secret, StringConstraints
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / ".env",
        env_file_encoding="utf-8-sig",
    )

    database_url: Secret[PostgresDsn]
    jwt_secret: Secret[Annotated[str, StringConstraints(min_length=32)]]
    access_token_minutes: Annotated[int, Field(ge=1)] = 15
    refresh_token_days: Annotated[int, Field(ge=1)] = 7
    secure_cookie: bool = False
