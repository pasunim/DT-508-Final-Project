from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import create_access_token, verify_password
from app.models import Driver, User


class AuthError(Exception):
    """ยืนยันตัวตนไม่สำเร็จ (อีเมลไม่พบ หรือรหัสผ่านผิด)"""


def authenticate(db: Session, email: str, password: str) -> dict:
    """
    ตรวจสอบ email/password แล้วคืน access token + ข้อมูลผู้ใช้

    หมายเหตุด้านความปลอดภัย (REQ-1.4 negative case): ไม่ว่าอีเมลจะไม่มีในระบบ
    หรือรหัสผ่านผิด ให้ throw AuthError เหมือนกัน เพื่อไม่เปิดเผยว่าอีเมลมีอยู่จริงหรือไม่
    (ป้องกัน user enumeration)
    """
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None or not verify_password(password, user.password_hash):
        raise AuthError("อีเมลหรือรหัสผ่านไม่ถูกต้อง")

    driver_id = str(user.driver_id) if user.driver_id else None
    driver_name = None
    if user.driver_id:
        driver = db.get(Driver, user.driver_id)
        driver_name = driver.name if driver else None
    token = create_access_token(subject=user.email, role=user.role, driver_id=driver_id)
    return {
        "access_token": token,
        "token_type": "bearer",
        "role": user.role,
        "email": user.email,
        "driver_id": driver_id,
        "driver_name": driver_name,
    }
