import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class TripStart(BaseModel):
    # จำเป็นเฉพาะตอน admin/operator เริ่มทริปแทนคนขับ — ถ้า caller เป็น driver เอง
    # backend จะใช้ driver_id จาก token แทนเสมอ (ดู api/trips.py)
    driver_id: uuid.UUID | None = None


class TripOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    driver_id: uuid.UUID
    started_at: datetime
    ended_at: datetime | None
