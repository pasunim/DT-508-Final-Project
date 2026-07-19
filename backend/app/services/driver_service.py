import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models import Driver, FaceEmbedding, User
from app.schemas.driver import DriverAccountCreate, DriverCreate, DriverPasswordReset


class DriverError(Exception):
    """ข้อผิดพลาดเชิง business ของ driver (เช่น เลขใบขับขี่ซ้ำ, อีเมลซ้ำ)"""


def _attach_email(db: Session, driver: Driver) -> Driver:
    """แนบ email ของ user account ที่ผูกกับ driver นี้ (ถ้ามี) เข้ากับ object ก่อนคืนออกไป"""
    user = db.execute(select(User).where(User.driver_id == driver.id)).scalar_one_or_none()
    driver.email = user.email if user else None  # type: ignore[attr-defined]
    has_face = db.execute(
        select(FaceEmbedding.id).where(FaceEmbedding.driver_id == driver.id)
    ).scalar_one_or_none()
    driver.has_face_embedding = has_face is not None  # type: ignore[attr-defined]
    return driver


def list_drivers(db: Session) -> list[Driver]:
    drivers = list(db.execute(select(Driver).order_by(Driver.name)).scalars().all())
    return [_attach_email(db, d) for d in drivers]


def get_driver(db: Session, driver_id: uuid.UUID) -> Driver | None:
    driver = db.get(Driver, driver_id)
    return _attach_email(db, driver) if driver else None


def create_driver(db: Session, payload: DriverCreate) -> Driver:
    # ต้องยินยอมก่อนถึงบันทึกได้ (REQ-1.2)
    if not payload.consent:
        raise DriverError("ต้องได้รับความยินยอมจากคนขับก่อนบันทึกข้อมูล")

    # กันเลขใบขับขี่ซ้ำ
    existing = db.execute(
        select(Driver).where(Driver.license_no == payload.license_no)
    ).scalar_one_or_none()
    if existing is not None:
        raise DriverError("เลขใบขับขี่นี้มีอยู่ในระบบแล้ว")

    # กันอีเมลซ้ำ (ต้อง unique ข้าม users ทั้งหมด ไม่ใช่แค่ driver)
    existing_email = db.execute(
        select(User).where(User.email == payload.email)
    ).scalar_one_or_none()
    if existing_email is not None:
        raise DriverError("อีเมลนี้มีผู้ใช้งานในระบบแล้ว")

    driver = Driver(
        name=payload.name,
        license_no=payload.license_no,
        consent_given_at=datetime.now(timezone.utc),
    )
    db.add(driver)
    db.flush()  # ให้ driver.id ถูกสร้างก่อนใช้เป็น FK ของ user

    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        role="driver",
        driver_id=driver.id,
    )
    db.add(user)
    db.commit()
    db.refresh(driver)
    driver.email = payload.email  # type: ignore[attr-defined]
    return driver


def create_driver_account(
    db: Session, driver_id: uuid.UUID, payload: DriverAccountCreate
) -> Driver:
    """ตั้งบัญชี login ย้อนหลังให้คนขับที่ลงทะเบียนไว้ก่อนมีระบบ login (เช่น สร้างก่อน
    ที่ระบบจะเพิ่ม email/password ตอน register) ใช้ endpoint แยกจาก create_driver"""
    driver = db.get(Driver, driver_id)
    if driver is None:
        raise DriverError("ไม่พบคนขับที่ระบุ")

    existing_user = db.execute(
        select(User).where(User.driver_id == driver_id)
    ).scalar_one_or_none()
    if existing_user is not None:
        raise DriverError("คนขับรายนี้มีบัญชี login อยู่แล้ว")

    existing_email = db.execute(
        select(User).where(User.email == payload.email)
    ).scalar_one_or_none()
    if existing_email is not None:
        raise DriverError("อีเมลนี้มีผู้ใช้งานในระบบแล้ว")

    user = User(
        email=payload.email,
        password_hash=hash_password(payload.password),
        role="driver",
        driver_id=driver_id,
    )
    db.add(user)
    db.commit()
    db.refresh(driver)
    driver.email = payload.email  # type: ignore[attr-defined]
    return driver


def reset_driver_password(
    db: Session, driver_id: uuid.UUID, payload: DriverPasswordReset
) -> Driver:
    """Admin ตั้งรหัสผ่านใหม่ให้คนขับ (ทดแทน 'forgot password' — ยังไม่มี email
    service ในระบบ จึงให้ admin เป็นคนรีเซ็ตแทนการส่ง reset link ทางอีเมล)"""
    driver = db.get(Driver, driver_id)
    if driver is None:
        raise DriverError("ไม่พบคนขับที่ระบุ")

    user = db.execute(
        select(User).where(User.driver_id == driver_id)
    ).scalar_one_or_none()
    if user is None:
        raise DriverError("คนขับรายนี้ยังไม่มีบัญชี login ให้รีเซ็ตรหัสผ่าน")

    user.password_hash = hash_password(payload.new_password)
    db.commit()
    db.refresh(driver)
    driver.email = user.email  # type: ignore[attr-defined]
    return driver


def delete_driver(db: Session, driver_id: uuid.UUID) -> bool:
    driver = db.get(Driver, driver_id)
    if driver is None:
        return False
    db.delete(driver)  # ON DELETE CASCADE จะลบ user account ที่ผูกไว้ตามไปด้วย
    db.commit()
    return True
