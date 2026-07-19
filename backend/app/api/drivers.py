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
from app.schemas.face_embedding import FaceEmbeddingCreate, FaceVerifyRequest, FaceVerifyResult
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
from app.services.face_embedding_service import (
    FaceEmbeddingError,
    delete_face_embedding,
    enroll_face,
    verify_face,
)

router = APIRouter(prefix="/api/drivers", tags=["drivers"])


@router.get("", response_model=list[DriverOut])
def get_drivers(db: Session = Depends(get_db), _=Depends(require_operator)):
    # รายชื่อคนขับทั้งหมด (มี PII: ชื่อ/อีเมล/เลขใบขับขี่) = admin/operator เท่านั้น
    # กัน driver คนหนึ่ง enumerate ข้อมูลเพื่อนร่วมงานทั้งบริษัท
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
    auth: dict = Depends(require_auth),
):
    # driver อ่านได้เฉพาะ record ของตัวเอง (ใช้เช็ค has_face_embedding ก่อนเริ่มทริป)
    # admin/operator อ่านของใครก็ได้ — กัน driver ดึง PII ของคนอื่นทีละคน
    if auth.get("role") == "driver" and auth.get("driver_id") != str(driver_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="ดูข้อมูลได้เฉพาะบัญชีของตัวเองเท่านั้น",
        )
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


@router.post("/{driver_id}/face", status_code=status.HTTP_201_CREATED)
def post_enroll_face(
    driver_id: uuid.UUID,
    payload: FaceEmbeddingCreate,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """Admin ลงทะเบียนใบหน้าคนขับ (REQ-1.1) — รับเฉพาะ embedding (128 ตัวเลข) ที่คำนวณ
    เสร็จแล้วฝั่ง browser ด้วย face-api.js ไม่รับ/ไม่เก็บภาพดิบ (REQ-7.3)"""
    try:
        enroll_face(db, driver_id, payload.embedding)
    except FaceEmbeddingError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    return {"ok": True}


@router.delete("/{driver_id}/face", status_code=status.HTTP_204_NO_CONTENT)
def remove_face(
    driver_id: uuid.UUID,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    """ลบข้อมูลใบหน้าตามคำขอ (REQ-1.5, right to be forgotten) โดยไม่ลบคนขับทั้ง record"""
    if not delete_face_embedding(db, driver_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ไม่พบข้อมูลใบหน้าของคนขับรายนี้")


@router.post("/{driver_id}/face/verify", response_model=FaceVerifyResult)
def post_verify_face(
    driver_id: uuid.UUID,
    payload: FaceVerifyRequest,
    db: Session = Depends(get_db),
    auth: dict = Depends(require_auth),
):
    """ยืนยันใบหน้าคนขับก่อนเริ่มทริป (REQ-1.3) — ต้อง login เป็นคนขับคนนั้นเองก่อน (2FA
    คู่กับ face) กันคนขับคนอื่นเรียก endpoint นี้แทนกัน"""
    if auth.get("role") == "driver" and auth.get("driver_id") != str(driver_id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="ยืนยันใบหน้าได้เฉพาะบัญชีของตัวเองเท่านั้น",
        )
    matched, distance = verify_face(db, driver_id, payload.embedding)
    return FaceVerifyResult(matched=matched, distance=distance)
