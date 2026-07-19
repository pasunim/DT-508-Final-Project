import uuid
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Driver, Event, Trip
from app.schemas.event import VALID_SEVERITIES, EventCreate


class EventError(Exception):
    """ข้อผิดพลาดเชิง business ของ event"""


def create_event(
    db: Session,
    payload: EventCreate,
    caller_driver_id: uuid.UUID | None = None,
) -> tuple[Event, Trip, Driver]:
    """สร้าง event ใหม่ คืน (event, trip, driver) มาด้วยเพื่อให้ API layer
    ประกอบ payload สำหรับ broadcast ผ่าน WebSocket ได้โดยไม่ต้อง query ซ้ำ

    ถ้า caller เป็น driver (ส่ง caller_driver_id มา) ต้องเป็นเจ้าของทริปนั้นจริง —
    กัน driver คนอื่นปลอม event (เช่น critical) ใส่ trip ของคนอื่น (IDOR/forgery)
    """
    if payload.severity not in VALID_SEVERITIES:
        raise EventError(f"severity ต้องเป็นหนึ่งใน {sorted(VALID_SEVERITIES)}")

    trip = db.get(Trip, payload.trip_id)
    if trip is None:
        raise EventError("ไม่พบทริปที่ระบุ")

    if caller_driver_id is not None and trip.driver_id != caller_driver_id:
        raise EventError("ไม่มีสิทธิ์บันทึกเหตุการณ์ลงทริปของคนขับรายอื่น")

    driver = db.get(Driver, trip.driver_id)

    event = Event(
        trip_id=payload.trip_id,
        severity=payload.severity,
        ear_value=payload.ear_value,
        mar_value=payload.mar_value,
        head_pose_value=payload.head_pose_value,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return event, trip, driver


def query_events(
    db: Session,
    driver_id: uuid.UUID | None = None,
    trip_id: uuid.UUID | None = None,
    severity: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> list[Event]:
    """Query เหตุการณ์ตามตัวกรอง (REQ-5.3) — join trips เพื่อ filter ตาม driver_id"""
    stmt = select(Event).join(Trip, Event.trip_id == Trip.id)
    if driver_id is not None:
        stmt = stmt.where(Trip.driver_id == driver_id)
    if trip_id is not None:
        stmt = stmt.where(Event.trip_id == trip_id)
    if severity is not None:
        stmt = stmt.where(Event.severity == severity)
    if date_from is not None:
        stmt = stmt.where(Event.created_at >= date_from)
    if date_to is not None:
        stmt = stmt.where(Event.created_at <= date_to)
    stmt = stmt.order_by(Event.created_at.desc())
    return list(db.execute(stmt).scalars().all())
