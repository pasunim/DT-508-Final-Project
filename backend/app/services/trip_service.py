import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Driver, Trip


class TripError(Exception):
    """ข้อผิดพลาดเชิง business ของ trip"""


def start_trip(db: Session, driver_id: uuid.UUID) -> Trip:
    driver = db.get(Driver, driver_id)
    if driver is None:
        raise TripError("ไม่พบคนขับที่ระบุ")

    # ถ้ามีทริปที่ยังไม่จบของคนขับคนนี้ (เช่น ปิดแอปกลางทริปไม่ได้กดจบ)
    # ให้ resume ทริปเดิมแทนการ error — คนขับจะไม่ติดตายเริ่มทริปใหม่ไม่ได้
    active = db.execute(
        select(Trip).where(Trip.driver_id == driver_id, Trip.ended_at.is_(None))
    ).scalar_one_or_none()
    if active is not None:
        return active

    trip = Trip(driver_id=driver_id)
    db.add(trip)
    db.commit()
    db.refresh(trip)
    return trip


def end_trip(db: Session, trip_id: uuid.UUID) -> Trip:
    trip = db.get(Trip, trip_id)
    if trip is None:
        raise TripError("ไม่พบทริปที่ระบุ")
    if trip.ended_at is not None:
        raise TripError("ทริปนี้จบไปแล้ว")
    trip.ended_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(trip)
    return trip


def get_trip(db: Session, trip_id: uuid.UUID) -> Trip | None:
    return db.get(Trip, trip_id)
