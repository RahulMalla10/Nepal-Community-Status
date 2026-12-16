from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Nepal Community Status"
    environment: str = "development"
    database_url: str = "postgresql+psycopg://rahul@/nepal_community_status"
    jwt_secret: str = "development-only-change-before-production"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""
    smtp_use_tls: bool = True
    media_root: str = "./media"
    initial_admin_email: str = ""
    anonymous_report_cookie_name: str = "anonymous_reporter"


settings = Settings()
