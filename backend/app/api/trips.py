import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import require_auth
from app.schemas.trip import TripOut, TripStart
from app.services.trip_service import TripError, end_trip, start_trip

router = APIRouter(prefix="/api/trips", tags=["trips"])


@router.post("/start", response_model=TripOut, status_code=status.HTTP_201_CREATED)
def post_start_trip(
    payload: TripStart,
    db: Session = Depends(get_db),
    auth=Depends(require_auth),
):
    # ถ้า caller เป็น driver เอง ต้องใช้ driver_id จาก token เท่านั้น — ห้ามเชื่อค่าที่ส่งมาใน
    # body เพราะ frontend ปลอมส่ง driver_id ของคนอื่นมาแทนได้ (ช่องโหว่แกล้งกัน/บันทึกผิดคน)
    # ถ้า caller เป็น admin/operator (ผู้ดูแลเลือกคนขับแทน) ยังใช้ driver_id จาก body ได้ตามเดิม
    if auth.get("role") == "driver":
        if not auth.get("driver_id"):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="บัญชีนี้ไม่ได้ผูกกับคนขับรายใด",
            )
        driver_id = uuid.UUID(auth["driver_id"])
    else:
        if payload.driver_id is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="ต้องระบุ driver_id",
            )
        driver_id = payload.driver_id

    try:
        return start_trip(db, driver_id)
    except TripError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


@router.post("/{trip_id}/end", response_model=TripOut)
def post_end_trip(
    trip_id: uuid.UUID,
    db: Session = Depends(get_db),
    _=Depends(require_auth),
):
    try:
        return end_trip(db, trip_id)
    except TripError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
