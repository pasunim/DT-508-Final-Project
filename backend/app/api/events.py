import asyncio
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
from app.core.deps import require_auth, require_operator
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
    auth: dict = Depends(require_auth),
):
    # ถ้า caller เป็น driver ต้องเป็นเจ้าของทริปเท่านั้น (กันปลอม event ใส่ทริปคนอื่น)
    # admin/operator บันทึกแทนได้ (caller_driver_id = None)
    caller_driver_id = None
    if auth.get("role") == "driver":
        if not auth.get("driver_id"):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="บัญชีนี้ไม่ได้ผูกกับคนขับรายใด",
            )
        caller_driver_id = uuid.UUID(auth["driver_id"])
    try:
        event, trip, driver = create_event(db, payload, caller_driver_id)
    except EventError as e:
        # ownership violation ควรเป็น 403 ไม่ใช่ 400
        if "ไม่มีสิทธิ์" in str(e):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(e))
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Broadcast ไปยัง control-center ทุกตัวที่ subscribe อยู่ (REQ-3.2/4.2)
    # ยิงแบบ fire-and-forget (create_task) ไม่ await — เพราะ event ถูก commit ลง DB แล้ว
    # (REQ-5.1) การส่ง real-time เป็น best-effort ไม่ควรทำให้ driver รอ/ค้างถ้า control-center
    # ตัวใดตัวหนึ่งช้าหรือ WS ส่งช้า (แยก failure domain)
    payload_out = {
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
    asyncio.create_task(control_center_manager.broadcast(payload_out))
    return event


@router.get(events_prefix, response_model=list[EventOut])
def get_events(
    driver_id: uuid.UUID | None = None,
    trip_id: uuid.UUID | None = None,
    severity: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    db: Session = Depends(get_db),
    # อ่านประวัติเหตุการณ์ของคนขับรายใดก็ได้ = ต้องเป็น admin/operator เท่านั้น
    # (กัน driver คนหนึ่งดูเหตุการณ์ของคนขับคนอื่นผ่าน ?driver_id=)
    _=Depends(require_operator),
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
