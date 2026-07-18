import json
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import RuleModel

MAX_MODEL_JSON_SIZE = 2 * 1024 * 1024  # 2MB - model.json มีแค่ topology/manifest ไม่ควรใหญ่กว่านี้
MAX_WEIGHTS_SIZE = 50 * 1024 * 1024  # 50MB - พอสำหรับโมเดล Teachable Machine ทั่วไป


class RuleModelError(Exception):
    """ข้อผิดพลาดเชิง business ของ rule model"""


def _validate_model_json(raw: bytes) -> dict:
    """Validate เนื้อหาไฟล์ model.json จริง ไม่ใช่แค่เช็คชื่อไฟล์ (REQ-6.2)
    ต้องเป็น JSON ที่ถูกต้องและมีโครงสร้างของ TFJS model (modelTopology + weightsManifest)"""
    if len(raw) > MAX_MODEL_JSON_SIZE:
        raise RuleModelError(
            f"ไฟล์ model.json มีขนาดใหญ่เกินกำหนด ({MAX_MODEL_JSON_SIZE // 1024 // 1024}MB)"
        )
    try:
        data = json.loads(raw)
    except (json.JSONDecodeError, UnicodeDecodeError):
        raise RuleModelError("model.json ไม่ใช่ไฟล์ JSON ที่ถูกต้อง (parse ไม่สำเร็จ)")

    if not isinstance(data, dict):
        raise RuleModelError("model.json ต้องเป็น JSON object")
    if "modelTopology" not in data:
        raise RuleModelError("model.json ไม่มีฟิลด์ modelTopology - ไม่ใช่ไฟล์โมเดล TFJS ที่ถูกต้อง")
    if "weightsManifest" not in data or not isinstance(data["weightsManifest"], list):
        raise RuleModelError(
            "model.json ไม่มีฟิลด์ weightsManifest ที่ถูกต้อง - ไม่สามารถโหลด weight ประกอบกับ topology ได้"
        )
    return data


def _validate_weights(raw: bytes) -> None:
    if len(raw) == 0:
        raise RuleModelError("ไฟล์ weights ว่างเปล่า")
    if len(raw) > MAX_WEIGHTS_SIZE:
        raise RuleModelError(
            f"ไฟล์ weights มีขนาดใหญ่เกินกำหนด ({MAX_WEIGHTS_SIZE // 1024 // 1024}MB)"
        )


def create_rule_model(
    db: Session,
    name: str,
    model_json_bytes: bytes,
    weights_bytes: bytes,
    uploaded_by: uuid.UUID | None,
) -> RuleModel:
    """อัปโหลดโมเดล TFJS ใหม่ (REQ-6.1) พร้อม validate ทั้ง 2 ไฟล์ก่อนบันทึกจริง (REQ-6.2)"""
    _validate_model_json(model_json_bytes)
    _validate_weights(weights_bytes)

    rule_model = RuleModel(
        name=name,
        model_json=model_json_bytes.decode("utf-8"),
        weights_bin=weights_bytes,
        is_active=False,
        uploaded_by=uploaded_by,
    )
    db.add(rule_model)
    db.commit()
    db.refresh(rule_model)
    return rule_model


def list_rule_models(db: Session) -> list[RuleModel]:
    return list(db.execute(select(RuleModel).order_by(RuleModel.created_at.desc())).scalars().all())


def get_rule_model(db: Session, model_id: uuid.UUID) -> RuleModel | None:
    return db.get(RuleModel, model_id)


def get_active_rule_model(db: Session) -> RuleModel | None:
    return db.execute(select(RuleModel).where(RuleModel.is_active.is_(True))).scalar_one_or_none()


def set_rule_model_active(db: Session, model_id: uuid.UUID, active: bool) -> RuleModel:
    """เปิด/ปิดการใช้งาน rule model (REQ-6.3) - เปิดโมเดลใหม่จะปิดโมเดลอื่นที่ active
    อยู่ก่อนหน้าโดยอัตโนมัติ (มีได้แค่ 1 โมเดล active พร้อมกัน) การปิดใช้งานไม่ลบโมเดลทิ้ง
    driver-client ฝั่งที่กำลังใช้อยู่จะ fallback ไปใช้เฉพาะ EAR/MAR เมื่อโมเดลถูกปิด
    (ไม่ error ทันทีตาม negative case ที่ระบุ)"""
    rule_model = get_rule_model(db, model_id)
    if rule_model is None:
        raise RuleModelError("ไม่พบโมเดลที่ระบุ")

    if active:
        db.execute(
            RuleModel.__table__.update()
            .where(RuleModel.is_active.is_(True))
            .values(is_active=False)
        )
    rule_model.is_active = active
    db.commit()
    db.refresh(rule_model)
    return rule_model


def delete_rule_model(db: Session, model_id: uuid.UUID) -> bool:
    rule_model = get_rule_model(db, model_id)
    if rule_model is None:
        return False
    db.delete(rule_model)
    db.commit()
    return True
