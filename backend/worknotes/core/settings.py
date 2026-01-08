from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Telegram
    bot_token: str = ""
    miniapp_url: str = ""

    # DB
    database_url: str = "sqlite+aiosqlite:///./data/worknotes.db"

    # Auth
    jwt_secret: str = "change-me"
    jwt_ttl_seconds: int = 86400

    # Tribute (payments/subscriptions)
    tribute_api_key: str = ""  # used for webhook signature verification too
    tribute_pro_product_id: int = 0  # digital product ID used as "Pro" purchase
    tribute_pro_days: int = 31  # fallback duration if webhook payload doesn't contain period_end

    # Feature flags
    dev_mode: bool = True
    cors_allow_origins: str = ""
    pro_bypass: bool = False  # if true, treat all users as Pro (useful for MVP demos)


settings = Settings()
