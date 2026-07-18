from datetime import datetime, timedelta, timezone

import bcrypt
import jwt

from app.core.config import settings


def hash_password(password: str) -> str:
    """Hash รหัสผ่านด้วย bcrypt (ตาม NFR-4 / REQ-7.2)"""
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """เทียบรหัสผ่าน plaintext กับ hash ที่เก็บใน DB"""
    return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))


def create_access_token(subject: str, role: str, driver_id: str | None = None) -> str:
    """สร้าง JWT access token (ตาม REQ-1.4 / NFR-5)

    driver_id ใส่เฉพาะ role="driver" — ฝัง driver_id ไว้ใน token เพื่อให้
    backend ระบุตัวตนคนขับจาก token โดยตรง ไม่ต้องเชื่อค่าที่ frontend ส่งมา
    """
    now = datetime.now(timezone.utc)
    payload = {
        "sub": subject,
        "role": role,
        "driver_id": driver_id,
        "iat": now,
        "exp": now + timedelta(minutes=settings.jwt_expire_minutes),
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> dict:
    """ถอดรหัส + verify JWT — throw jwt.PyJWTError ถ้า token ไม่ถูกต้อง/หมดอายุ"""
    return jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
