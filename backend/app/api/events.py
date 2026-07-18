import uuid
from datetime import datetime

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from jwt import PyJWTError
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import require_auth
from app.core.security import decode_access_token
from app.core.ws_manager import control_center_manager, driver_connection_manager
from app.schemas.event import EventCreate, EventOut
from app.services.event_service import EventError, create_event, query_events

router = APIRouter(tags=["events"])
events_prefix = "/api/events"


@router.post(events_prefix, response_model=EventOut, status_code=status.HTTP_201_CREATED)
async def post_event(
    payload: EventCreate,
    db: Session = Depends(get_db),
    _=Depends(require_auth),
):
    try:
        event, trip, driver = create_event(db, payload)
    except EventError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Broadcast ไปยัง control-center ทุกตัวที่ subscribe อยู่ (REQ-3.2/4.2) — ไม่บล็อก
    # การตอบ response ของ driver ถ้า broadcast ล้มเหลว (แยก failure domain จาก REQ-5.1)
    await control_center_manager.broadcast(
        {
            "type": "event",
            "event_id": str(event.id),
            "trip_id": str(event.trip_id),
            "driver_id": str(trip.driver_id),
            "driver_name": driver.name if driver else None,
            "severity": event.severity,
            "ear_value": event.ear_value,
            "mar_value": event.mar_value,
            "head_pose_value": event.head_pose_value,
            "created_at": event.created_at,
        }
    )
    return event


@router.get(events_prefix, response_model=list[EventOut])
def get_events(
    driver_id: uuid.UUID | None = None,
    trip_id: uuid.UUID | None = None,
    severity: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    db: Session = Depends(get_db),
    _=Depends(require_auth),
):
    return query_events(db, driver_id, trip_id, severity, date_from, date_to)


@router.websocket("/api/ws/control-center")
async def ws_control_center(websocket: WebSocket, token: str = Query(...)):
    """
    Control-center subscribe endpoint (REQ-4.2/4.4) — auth ผ่าน query param
    เพราะ WebSocket handshake ของเบราว์เซอร์ส่ง custom header ไม่ได้
    """
    try:
        payload = decode_access_token(token)
    except PyJWTError:
        await websocket.close(code=4401)
        return
    if payload.get("role") not in ("admin", "operator"):
        await websocket.close(code=4403)
        return

    await control_center_manager.connect(websocket)
    try:
        while True:
            # ไม่ต้องประมวลผลข้อความจาก client — แค่รอจนกว่าจะ disconnect
            # (ใช้ receive เพื่อตรวจจับการหลุดการเชื่อมต่อ)
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        control_center_manager.disconnect(websocket)


@router.websocket("/api/ws/driver")
async def ws_driver(websocket: WebSocket, token: str = Query(...)):
    """
    Driver-client subscribe endpoint (REQ-3.3) — รับข้อความ/เสียงเตือนจาก operator
    auth ผ่าน query param เหมือน control-center, ผูก connection ด้วย driver_id จาก token
    เท่านั้น (กันคนขับปลอม subscribe แทนคนอื่น)
    """
    try:
        payload = decode_access_token(token)
    except PyJWTError:
        await websocket.close(code=4401)
        return
    if payload.get("role") != "driver" or not payload.get("driver_id"):
        await websocket.close(code=4403)
        return

    driver_id = payload["driver_id"]
    await driver_connection_manager.connect(driver_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        driver_connection_manager.disconnect(driver_id, websocket)
