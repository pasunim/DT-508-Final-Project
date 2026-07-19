import uuid
from datetime import datetime

from pgvector.sqlalchemy import Vector
from sqlalchemy import DateTime, ForeignKey, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base

# ขนาด embedding ของ face-api.js (FaceRecognitionNet ให้ descriptor 128 มิติ) — รันฝั่ง
# browser ล้วน ไม่ต้องพึ่ง backend model หนักๆ (เปลี่ยนจากแผนเดิมที่ระบุ DeepFace/512
# เพราะ face-api.js ใช้ TensorFlow.js อยู่แล้วเหมือน rule model, ไม่เพิ่ม dependency ฝั่ง server)
FACE_EMBEDDING_DIM = 128


class FaceEmbedding(Base):
    __tablename__ = "face_embeddings"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    driver_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("drivers.id", ondelete="CASCADE"), nullable=False
    )
    embedding: Mapped[list[float]] = mapped_column(Vector(FACE_EMBEDDING_DIM), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
