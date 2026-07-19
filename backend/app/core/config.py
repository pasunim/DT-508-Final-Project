from pydantic_settings import BaseSettings, SettingsConfigDict

# ค่า default ของ jwt_secret สำหรับ dev เท่านั้น — ถ้ารันด้วย ENVIRONMENT=production
# แล้วยังใช้ค่านี้อยู่ ระบบจะ raise ตอน startup (fail closed) กันการ deploy โดยลืมตั้ง secret
# ซึ่งจะทำให้ใครก็ปลอม JWT admin ได้ด้วย secret ที่ commit อยู่ใน repo
_DEV_JWT_SECRET = "dev-only-secret-change-me-in-production"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    # คั่นด้วย comma เช่น "https://driveguard-driver.vercel.app,https://driveguard-control.vercel.app"
    cors_origins: str = "http://localhost:3000,http://localhost:3002"

    # ระบุ environment: "development" (default) หรือ "production"
    environment: str = "development"

    # JWT — ตั้งค่า JWT_SECRET จริงผ่าน env var ตอน deploy (ห้ามใช้ default นี้ใน production)
    jwt_secret: str = _DEV_JWT_SECRET
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24  # 24 ชั่วโมง

    @property
    def cors_origins_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()

# ป้องกันการ deploy production ด้วย JWT secret เริ่มต้นที่รู้กันทั้งโลก (committed ใน repo)
if settings.environment == "production" and settings.jwt_secret == _DEV_JWT_SECRET:
    raise RuntimeError(
        "JWT_SECRET ยังเป็นค่า dev เริ่มต้นแต่ ENVIRONMENT=production — "
        "ต้องตั้ง JWT_SECRET เป็นค่าลับจริงก่อน deploy (ไม่งั้นใครก็ปลอม token admin ได้)"
    )
