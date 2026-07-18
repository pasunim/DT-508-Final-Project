import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import require_admin, require_auth
from app.schemas.rule_model import RuleModelOut
from app.services.rule_model_service import (
    RuleModelError,
    create_rule_model,
    delete_rule_model,
    get_active_rule_model,
    get_rule_model,
    list_rule_models,
    set_rule_model_active,
)

router = APIRouter(prefix="/api/rule-models", tags=["rule-models"])


@router.get("", response_model=list[RuleModelOut])
def get_rule_models(db: Session = Depends(get_db), _=Depends(require_auth)):
    return list_rule_models(db)


@router.post("", response_model=RuleModelOut, status_code=status.HTTP_201_CREATED)
async def post_rule_model(
    name: str = Form(...),
    model_json: UploadFile = File(..., description="model.json ของ TFJS"),
    weights: UploadFile = File(..., description="ไฟล์ weight shard (.bin)"),
    db: Session = Depends(get_db),
    auth: dict = Depends(require_admin),
):
    model_json_bytes = await model_json.read()
    weights_bytes = await weights.read()
    uploaded_by = uuid.UUID(auth["sub"]) if _is_uuid(auth.get("sub")) else None
    try:
        return create_rule_model(db, name, model_json_bytes, weights_bytes, uploaded_by)
    except RuleModelError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


def _is_uuid(value: str | None) -> bool:
    if not value:
        return False
    try:
        uuid.UUID(value)
        return True
    except ValueError:
        return False


@router.post("/{model_id}/activate", response_model=RuleModelOut)
def post_activate_rule_model(
    model_id: uuid.UUID,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    try:
        return set_rule_model_active(db, model_id, True)
    except RuleModelError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


@router.post("/{model_id}/deactivate", response_model=RuleModelOut)
def post_deactivate_rule_model(
    model_id: uuid.UUID,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    try:
        return set_rule_model_active(db, model_id, False)
    except RuleModelError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


@router.delete("/{model_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_rule_model(
    model_id: uuid.UUID,
    db: Session = Depends(get_db),
    _=Depends(require_admin),
):
    if not delete_rule_model(db, model_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ไม่พบโมเดล")


@router.get("/active/model.json")
def get_active_model_json(db: Session = Depends(get_db), _=Depends(require_auth)):
    """ให้ driver-client ดึง model.json ของโมเดลที่ active อยู่ (REQ-2.5)
    ถ้าไม่มีโมเดล active ตอบ 404 เพื่อให้ client แยกแยะจากกรณี network error"""
    rule_model = get_active_rule_model(db)
    if rule_model is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ไม่มีโมเดลที่เปิดใช้งานอยู่")
    return Response(content=rule_model.model_json, media_type="application/json")


@router.get("/active/weights.bin")
def get_active_model_weights(db: Session = Depends(get_db), _=Depends(require_auth)):
    rule_model = get_active_rule_model(db)
    if rule_model is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ไม่มีโมเดลที่เปิดใช้งานอยู่")
    return StreamingResponse(
        iter([rule_model.weights_bin]), media_type="application/octet-stream"
    )
