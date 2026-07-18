from pydantic import BaseModel, Field

VALID_MESSAGE_SEVERITIES = {"info", "warn", "critical"}


class MessageCreate(BaseModel):
    """Operator ส่งข้อความ/เสียงเตือนกลับไปยังคนขับที่ระบุ (REQ-3.3)"""

    text: str = Field(min_length=1, max_length=500)
    severity: str = Field(default="info", description="info | warn | critical")


class MessageSendResult(BaseModel):
    delivered: bool = Field(description="True ถ้าคนขับ online และได้รับข้อความจริง")
