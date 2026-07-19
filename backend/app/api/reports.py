import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import require_operator
from app.schemas.report import DriverHistory, DriverSummary
from app.services.report_service import (
    driver_history,
    driver_summary,
    driver_summary_pdf,
    events_to_csv,
)

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("/drivers/summary", response_model=list[DriverSummary])
def get_driver_summary(
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    db: Session = Depends(get_db),
    _=Depends(require_operator),
):
    return driver_summary(db, date_from, date_to)


@router.get("/drivers/{driver_id}/history", response_model=DriverHistory)
def get_driver_history(
    driver_id: uuid.UUID,
    days: int = 14,
    db: Session = Depends(get_db),
    _=Depends(require_operator),
):
    """ประวัติรายวันของคนขับ ย้อนหลัง `days` วัน (ค่าเริ่มต้น 14 วัน) เพื่อดูเทรนด์วันต่อวัน"""
    if days < 1 or days > 90:
        raise HTTPException(status_code=400, detail="days ต้องอยู่ระหว่าง 1-90")
    try:
        return driver_history(db, driver_id, days)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/drivers/summary.pdf")
def get_driver_summary_pdf(
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    db: Session = Depends(get_db),
    _=Depends(require_operator),
):
    pdf_bytes = driver_summary_pdf(db, date_from, date_to)
    return StreamingResponse(
        iter([pdf_bytes]),
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=driveguard-driver-summary.pdf"},
    )


@router.get("/events.csv")
def get_events_csv(
    driver_id: uuid.UUID | None = None,
    trip_id: uuid.UUID | None = None,
    severity: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    db: Session = Depends(get_db),
    _=Depends(require_operator),
):
    csv_text = events_to_csv(db, driver_id, trip_id, severity, date_from, date_to)
    return StreamingResponse(
        iter([csv_text]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=driveguard-events.csv"},
    )
