import uuid
from datetime import datetime

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import require_operator
from app.schemas.report import DriverSummary
from app.services.report_service import driver_summary, driver_summary_pdf, events_to_csv

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("/drivers/summary", response_model=list[DriverSummary])
def get_driver_summary(db: Session = Depends(get_db), _=Depends(require_operator)):
    return driver_summary(db)


@router.get("/drivers/summary.pdf")
def get_driver_summary_pdf(db: Session = Depends(get_db), _=Depends(require_operator)):
    pdf_bytes = driver_summary_pdf(db)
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
