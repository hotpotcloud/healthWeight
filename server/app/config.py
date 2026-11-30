"""应用配置：从环境变量与 .env 读取，统一提供类型安全的设置对象。"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    database_url: str = "sqlite:///./health_weight.db"
    secret_key: str = "dev-only-change-me-in-production-0a1b2c3d4e5f"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 10080  # 7 天

    wechat_appid: str = ""
    wechat_secret: str = ""

    admin_username: str = "admin"
    admin_password: str = "admin123"

    cors_origins: str = "*"

    @property
    def cors_origin_list(self) -> list[str]:
        if self.cors_origins.strip() == "*":
            return ["*"]
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]

    @property
    def wechat_enabled(self) -> bool:
        """只有同时配置 AppID 与 Secret 才走真实微信 jscode2session。"""
        return bool(self.wechat_appid and self.wechat_secret)


@lru_cache
def get_settings() -> Settings:
    return Settings()
