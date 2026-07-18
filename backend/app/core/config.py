from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    # คั่นด้วย comma เช่น "https://driveguard-driver.vercel.app,https://driveguard-control.vercel.app"
    cors_origins: str = "http://localhost:3000,http://localhost:3002"

    # JWT — ตั้งค่า JWT_SECRET จริงผ่าน env var ตอน deploy (ห้ามใช้ default นี้ใน production)
    jwt_secret: str = "dev-only-secret-change-me-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24  # 24 ชั่วโมง

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
