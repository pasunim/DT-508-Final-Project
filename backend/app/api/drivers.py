import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import require_admin, require_auth, require_operator
from app.core.ws_manager import driver_connection_manager
from app.schemas.driver import (
    DriverAccountCreate,
    DriverCreate,
    DriverOut,
    DriverPasswordReset,
)
from app.schemas.message import MessageCreate, MessageSendResult
from app.services.driver_service import (
    DriverError,
    create_driver,
    create_driver_account,
    delete_driver,
    get_driver,
    list_drivers,
    reset_driver_password,
)

router = APIRouter(prefix="/api/drivers", tags=["drivers"])


@router.get("", response_model=list[DriverOut])
def get_drivers(db: Session = Depends(get_db), _=Depends(require_auth)):
    return list_drivers(db)


@router.post("", response_model=DriverOut, status_code=status.HTTP_201_CREATED)
def post_driver(
    payload: DriverCreate,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    try:
        return create_driver(db, payload)
    except DriverError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.get("/{driver_id}", response_model=DriverOut)
def get_one_driver(
    driver_id: uuid.UUID,
    db: Session = Depends(get_db),
    _=Depends(require_auth),
):
    driver = get_driver(db, driver_id)
    if driver is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ไม่พบคนขับ")
    return driver


@router.delete("/{driver_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_driver(
    driver_id: uuid.UUID,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    if not delete_driver(db, driver_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ไม่พบคนขับ")


@router.post("/{driver_id}/account", response_model=DriverOut, status_code=status.HTTP_201_CREATED)
def post_driver_account(
    driver_id: uuid.UUID,
    payload: DriverAccountCreate,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """ตั้งบัญชี login ย้อนหลังให้คนขับที่ลงทะเบียนไว้ก่อนมีระบบ login"""
    try:
        return create_driver_account(db, driver_id, payload)
    except DriverError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{driver_id}/reset-password", response_model=DriverOut)
def post_reset_driver_password(
    driver_id: uuid.UUID,
    payload: DriverPasswordReset,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """Admin ตั้งรหัสผ่านใหม่ให้คนขับ (แทนการส่ง reset link ทางอีเมล)"""
    try:
        return reset_driver_password(db, driver_id, payload)
    except DriverError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{driver_id}/message", response_model=MessageSendResult)
async def post_message_to_driver(
    driver_id: uuid.UUID,
    payload: MessageCreate,
    db: Session = Depends(get_db),
    _=Depends(require_operator),
):
    """Operator ส่งข้อความ/เสียงเตือนกลับไปยังคนขับที่ระบุ (REQ-3.3) — ถ้าคนขับ
    ไม่ได้ online อยู่ (ไม่ได้เปิด driver-client ค้างไว้) ต้องแจ้ง operator ว่าส่งไม่สำเร็จ
    ไม่ใช่ตอบว่าสำเร็จทั้งที่ยังไม่ถึง"""
    if get_driver(db, driver_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ไม่พบคนขับ")

    delivered = await driver_connection_manager.send_to_driver(
        str(driver_id),
        {
            "type": "message",
            "text": payload.text,
            "severity": payload.severity,
        },
    )
    return MessageSendResult(delivered=delivered)
