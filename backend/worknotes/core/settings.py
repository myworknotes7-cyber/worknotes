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
    pro_bypass: bool = True  # if true, treat all users as Pro (useful for MVP demos)

    # Docs viewer / file source
    file_source: str = "mock"  # mock|telegram
    tg_mock_dir: str = "data/tg_mock"
    pdf_cache_dir: str = "data/pdf_cache"
    pdf_cache_ttl_seconds: int = 3600
    pdf_cache_max_total_bytes: int = 100_000_000
    text_max_edit_bytes: int = 2_000_000

    # Telegram batch import
    tg_batch_max_files: int = 30
    tg_batch_window_seconds: int = 4
    tg_batch_media_window_seconds: int = 2

    # Background processing (Celery)
    celery_broker_url: str = "redis://localhost:6379/0"
    celery_result_backend: str = "redis://localhost:6379/0"
    celery_always_eager: bool = False
    celery_skip_processing: bool = False


settings = Settings()
