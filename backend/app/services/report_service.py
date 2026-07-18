import csv
import io
import os
import uuid
from datetime import datetime

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Driver, Event, Trip
from app.schemas.report import DriverSummary
from app.services.event_service import query_events

# reportlab ไม่มีฟอนต์ที่รองรับภาษาไทยติดมาด้วย (ชื่อคนขับภาษาไทยจะกลายเป็นกล่องสี่เหลี่ยม)
# จึง bundle Noto Sans Thai มาเองใน repo แทนการพึ่ง font ของระบบปฏิบัติการ ซึ่งจะไม่มีบน
# container ที่ deploy จริง (Render ใช้ Linux base image ที่ไม่มี Thai font ติดตั้งมา)
_FONT_PATH = os.path.join(os.path.dirname(__file__), "..", "assets", "fonts", "NotoSansThai-Regular.ttf")
_FONT_NAME = "NotoSansThai"
if _FONT_NAME not in pdfmetrics.getRegisteredFontNames():
    pdfmetrics.registerFont(TTFont(_FONT_NAME, _FONT_PATH))


def _driver_names_by_trip(db: Session, events: list[Event]) -> dict[uuid.UUID, str]:
    """หา driver name ของแต่ละ event ผ่าน trip_id (ใช้ร่วมกันระหว่าง CSV/PDF export)"""
    trip_ids = {e.trip_id for e in events}
    if not trip_ids:
        return {}
    trips = db.execute(select(Trip).where(Trip.id.in_(trip_ids))).scalars().all()
    driver_ids = {t.driver_id for t in trips}
    drivers = db.execute(select(Driver).where(Driver.id.in_(driver_ids))).scalars().all()
    driver_by_id = {d.id: d.name for d in drivers}
    trip_driver = {t.id: t.driver_id for t in trips}
    return {t.id: driver_by_id.get(trip_driver[t.id], "-") for t in trips}


def driver_summary(db: Session) -> list[DriverSummary]:
    """สรุปจำนวนทริป/เหตุการณ์รายคนขับ (REQ-5.2) - LEFT JOIN เพื่อให้คนขับที่ยังไม่เคย
    มีทริปเลยยังปรากฏในผลลัพธ์ด้วยค่า 0 แทนที่จะหายไปจากรายงาน"""
    trip_counts = (
        select(Trip.driver_id, func.count(Trip.id).label("trip_count"))
        .group_by(Trip.driver_id)
        .subquery()
    )
    event_counts = (
        select(
            Trip.driver_id.label("driver_id"),
            func.count(Event.id).label("event_count"),
            func.count(Event.id).filter(Event.severity == "watch").label("watch_count"),
            func.count(Event.id).filter(Event.severity == "warn").label("warn_count"),
            func.count(Event.id).filter(Event.severity == "critical").label("critical_count"),
        )
        .join(Event, Event.trip_id == Trip.id)
        .group_by(Trip.driver_id)
        .subquery()
    )

    stmt = (
        select(
            Driver.id,
            Driver.name,
            func.coalesce(trip_counts.c.trip_count, 0),
            func.coalesce(event_counts.c.event_count, 0),
            func.coalesce(event_counts.c.watch_count, 0),
            func.coalesce(event_counts.c.warn_count, 0),
            func.coalesce(event_counts.c.critical_count, 0),
        )
        .outerjoin(trip_counts, trip_counts.c.driver_id == Driver.id)
        .outerjoin(event_counts, event_counts.c.driver_id == Driver.id)
        .order_by(Driver.name)
    )

    rows = db.execute(stmt).all()
    return [
        DriverSummary(
            driver_id=row[0],
            driver_name=row[1],
            trip_count=row[2],
            event_count=row[3],
            watch_count=row[4],
            warn_count=row[5],
            critical_count=row[6],
        )
        for row in rows
    ]


def events_to_csv(
    db: Session,
    driver_id: uuid.UUID | None = None,
    trip_id: uuid.UUID | None = None,
    severity: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
) -> str:
    """Export ประวัติเหตุการณ์เป็น CSV ตามตัวกรองเดียวกับ GET /api/events (REQ-5.4)
    ถ้าไม่มีข้อมูลตามเงื่อนไข ยังคืนไฟล์ CSV ที่มีแค่ header (ไม่ใช่ error) เพื่อให้เปิดดูได้
    ว่า "ไม่มีข้อมูล" อย่างชัดเจน แทนไฟล์ว่างเปล่าที่สับสน"""
    events = query_events(db, driver_id, trip_id, severity, date_from, date_to)
    driver_names = _driver_names_by_trip(db, events)

    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(
        ["event_id", "trip_id", "driver_name", "severity", "ear_value", "mar_value", "head_pose_value", "created_at"]
    )
    for e in events:
        writer.writerow(
            [
                e.id,
                e.trip_id,
                driver_names.get(e.trip_id, "-"),
                e.severity,
                e.ear_value if e.ear_value is not None else "",
                e.mar_value if e.mar_value is not None else "",
                e.head_pose_value if e.head_pose_value is not None else "",
                e.created_at.isoformat(),
            ]
        )
    return buffer.getvalue()


def driver_summary_pdf(db: Session) -> bytes:
    """สร้างรายงานสรุปสถิติรายคนขับเป็น PDF (REQ-5.4) - ใช้ตารางสรุปแทนการ dump
    event ดิบทั้งหมด เพราะเหมาะกับการพิมพ์/นำเสนอมากกว่า"""
    summary = driver_summary(db)

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4)
    base_styles = getSampleStyleSheet()
    title_style = ParagraphStyle("ThaiTitle", parent=base_styles["Title"], fontName=_FONT_NAME)
    normal_style = ParagraphStyle("ThaiNormal", parent=base_styles["Normal"], fontName=_FONT_NAME)
    elements = [
        Paragraph("DriveGuard - รายงานสรุปสถิติรายคนขับ", title_style),
        Spacer(1, 12),
    ]

    if not summary:
        elements.append(Paragraph("ไม่มีข้อมูลคนขับในระบบ", normal_style))
    else:
        header = ["ชื่อคนขับ", "จำนวนทริป", "เหตุการณ์ทั้งหมด", "Watch", "Warn", "Critical"]
        data = [header] + [
            [
                row.driver_name,
                str(row.trip_count),
                str(row.event_count),
                str(row.watch_count),
                str(row.warn_count),
                str(row.critical_count),
            ]
            for row in summary
        ]
        table = Table(data, repeatRows=1)
        table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#343a40")),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, -1), _FONT_NAME),
                    ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                    ("ALIGN", (1, 0), (-1, -1), "CENTER"),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8f9fa")]),
                ]
            )
        )
        elements.append(table)

    doc.build(elements)
    return buffer.getvalue()
