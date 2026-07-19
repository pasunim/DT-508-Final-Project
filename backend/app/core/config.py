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

    # Database connection pool — ปรับเผื่อ concurrency (เป้าหมาย ~20 users, scale up ได้)
    # pool_size = connection ที่เปิดค้างไว้, max_overflow = เปิดเพิ่มชั่วคราวเมื่อ burst
    # รวม pool_size + max_overflow = จำนวน connection สูงสุดต่อ 1 process
    # (Neon free tier limit ~100 connection, ค่านี้ปลอดภัยและเผื่อ scale หลาย worker/instance ได้)
    db_pool_size: int = 10
    db_max_overflow: int = 20
    db_pool_timeout: int = 30  # วินาทีที่รอ connection ว่างก่อน error (กันค้างถาวรตอน pool เต็ม)

    # Redis — ใช้เป็น pub/sub backplane ให้ WebSocket broadcast ทำงานข้าม worker/instance ได้
    # (ตอนนี้ UVICORN_WORKERS=1 ยังไม่จำเป็นต้องมี Redis แต่เตรียมไว้เผื่อ scale เกิน 1 worker/instance
    # โดยไม่ต้องแก้โค้ดใหม่ตอนนั้น) None = ปิดใช้งาน Redis (fallback เป็น local-only แบบเดิม)
    redis_url: str | None = None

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
