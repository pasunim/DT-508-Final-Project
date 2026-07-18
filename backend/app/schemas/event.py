import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

# ระดับความรุนแรงที่ยอมรับ (ตรงกับ FR-2.5 / SRS ภาคผนวก A)
VALID_SEVERITIES = {"watch", "warn", "critical"}


class EventCreate(BaseModel):
    trip_id: uuid.UUID
    severity: str = Field(description="watch / warn / critical")
    ear_value: float | None = None
    mar_value: float | None = None
    head_pose_value: float | None = None


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    trip_id: uuid.UUID
    severity: str
    ear_value: float | None
    mar_value: float | None
    head_pose_value: float | None
    created_at: datetime
