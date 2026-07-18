import uuid

from pydantic import BaseModel


class DriverSummary(BaseModel):
    """สรุปสถิติรายคนขับ (REQ-5.2) - คนขับที่ยังไม่เคยมีทริปเลยแสดงเป็น 0 ไม่ใช่ error"""

    driver_id: uuid.UUID
    driver_name: str
    trip_count: int
    event_count: int
    watch_count: int
    warn_count: int
    critical_count: int
