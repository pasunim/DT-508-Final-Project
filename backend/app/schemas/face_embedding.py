import uuid

from pydantic import BaseModel, Field

from app.models.face_embedding import FACE_EMBEDDING_DIM


class FaceEmbeddingCreate(BaseModel):
    """เก็บ embedding เท่านั้น (128 ตัวเลข) ไม่รับ/ไม่เก็บภาพดิบ (REQ-7.3) — คำนวณจาก
    ใบหน้าเสร็จแล้วฝั่ง browser ด้วย face-api.js ก่อนส่งมาที่นี่"""

    embedding: list[float] = Field(min_length=FACE_EMBEDDING_DIM, max_length=FACE_EMBEDDING_DIM)


class FaceEmbeddingOut(BaseModel):
    id: uuid.UUID
    driver_id: uuid.UUID
    has_embedding: bool = True


class FaceVerifyRequest(BaseModel):
    embedding: list[float] = Field(min_length=FACE_EMBEDDING_DIM, max_length=FACE_EMBEDDING_DIM)


class FaceVerifyResult(BaseModel):
    matched: bool
    distance: float | None = None
