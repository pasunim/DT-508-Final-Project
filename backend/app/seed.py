"""
Seed ผู้ใช้เริ่มต้นสำหรับ demo/dev (admin + operator)

รัน: python -m app.seed
ปลอดภัยต่อการรันซ้ำ (idempotent) — ถ้าอีเมลมีอยู่แล้วจะข้าม ไม่สร้างซ้ำ
"""

from sqlalchemy import select

from app.core.db import SessionLocal
from app.core.security import hash_password
from app.models import User

# หมายเหตุ: ใช้ domain .app (ไม่ใช่ .local) เพราะ EmailStr/email-validator ปฏิเสธ
# domain แบบ special-use เช่น .local — ไม่งั้น login endpoint จะ reject ที่ validation
SEED_USERS = [
    {"email": "admin@driveguard.app", "password": "admin123", "role": "admin"},
    {"email": "operator@driveguard.app", "password": "operator123", "role": "operator"},
]


def seed() -> None:
    db = SessionLocal()
    try:
        for entry in SEED_USERS:
            existing = db.execute(
                select(User).where(User.email == entry["email"])
            ).scalar_one_or_none()
            if existing is not None:
                print(f"ข้าม (มีอยู่แล้ว): {entry['email']}")
                continue
            user = User(
                email=entry["email"],
                password_hash=hash_password(entry["password"]),
                role=entry["role"],
            )
            db.add(user)
            print(f"สร้างใหม่: {entry['email']} (role={entry['role']})")
        db.commit()
        print("seed เสร็จสิ้น")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
