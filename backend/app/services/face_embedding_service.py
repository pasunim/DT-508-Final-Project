import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Driver, FaceEmbedding

# face-api.js ใช้ euclidean distance ระหว่าง descriptor เปรียบเทียบใบหน้า — งานวิจัย/
# ตัวอย่างการใช้งานทั่วไปแนะนำ threshold 0.6 (ต่ำกว่า = หน้าเดียวกัน, สูงกว่า = คนละคน)
MATCH_THRESHOLD = 0.6


class FaceEmbeddingError(Exception):
    """ข้อผิดพลาดเชิง business ของ face embedding"""


def enroll_face(db: Session, driver_id: uuid.UUID, embedding: list[float]) -> FaceEmbedding:
    """บันทึก embedding ของคนขับ (REQ-1.1) — คนขับ 1 คนมี embedding ล่าสุดได้ 1 ชุด
    (ลงทะเบียนซ้ำ = แทนที่อันเก่า ไม่สะสมหลายใบหน้าต่อคน)"""
    driver = db.get(Driver, driver_id)
    if driver is None:
        raise FaceEmbeddingError("ไม่พบคนขับที่ระบุ")
    if driver.consent_given_at is None:
        raise FaceEmbeddingError("ต้องได้รับความยินยอมจากคนขับก่อนบันทึกใบหน้า")

    existing = db.execute(
        select(FaceEmbedding).where(FaceEmbedding.driver_id == driver_id)
    ).scalar_one_or_none()
    if existing is not None:
        db.delete(existing)
        db.flush()

    face_embedding = FaceEmbedding(driver_id=driver_id, embedding=embedding)
    db.add(face_embedding)
    db.commit()
    db.refresh(face_embedding)
    return face_embedding


def has_face_embedding(db: Session, driver_id: uuid.UUID) -> bool:
    return (
        db.execute(
            select(FaceEmbedding.id).where(FaceEmbedding.driver_id == driver_id)
        ).scalar_one_or_none()
        is not None
    )


def verify_face(db: Session, driver_id: uuid.UUID, embedding: list[float]) -> tuple[bool, float | None]:
    """เทียบ embedding ที่ส่งมากับที่บันทึกไว้ของคนขับคนนี้โดยเฉพาะ (ไม่ใช่ค้นหาทั้งฐานข้อมูล)
    เพราะยืนยันตัวตนคู่กับ login แล้ว (2FA) — ไม่พบ embedding ที่ลงทะเบียนไว้ = ปฏิเสธ"""
    stored = db.execute(
        select(FaceEmbedding).where(FaceEmbedding.driver_id == driver_id)
    ).scalar_one_or_none()
    if stored is None:
        return False, None

    distance = _euclidean_distance(stored.embedding, embedding)
    return distance < MATCH_THRESHOLD, distance


def delete_face_embedding(db: Session, driver_id: uuid.UUID) -> bool:
    """ลบเฉพาะข้อมูลใบหน้าตามคำขอ (REQ-1.5, right to be forgotten) โดยไม่ลบ driver record ทั้งหมด"""
    existing = db.execute(
        select(FaceEmbedding).where(FaceEmbedding.driver_id == driver_id)
    ).scalar_one_or_none()
    if existing is None:
        return False
    db.delete(existing)
    db.commit()
    return True


def _euclidean_distance(a: list[float], b: list[float]) -> float:
    return sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5
