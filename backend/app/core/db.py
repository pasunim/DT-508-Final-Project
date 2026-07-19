from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings

# ตั้ง connection pool เผื่อ concurrency (~20 users, scale up ได้):
# - pool_pre_ping: เช็ค connection ก่อนใช้ กัน error จาก connection ที่ถูก DB ตัดทิ้ง
#   (สำคัญมากกับ Neon/serverless ที่ปิด idle connection) — ตัด connection เสียทิ้งอัตโนมัติ
# - pool_recycle: รีไซเคิล connection ทุก 30 นาที กัน connection ค้างนานเกินจน DB ตัด
# - pool_size + max_overflow: รองรับ request พร้อมกันได้ถึง 30 ต่อ process
engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    pool_size=settings.db_pool_size,
    max_overflow=settings.db_max_overflow,
    pool_timeout=settings.db_pool_timeout,
    pool_recycle=1800,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db() -> Session:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
