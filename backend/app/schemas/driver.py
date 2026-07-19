import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class DriverCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    license_no: str = Field(min_length=1, max_length=50)
    consent: bool = Field(description="คนขับยินยอมให้เก็บข้อมูล (REQ-1.2)")
    # บัญชีสำหรับ driver ล็อกอินเข้า driver-client ด้วยตัวเอง (กันเลือกคนขับผิด/แกล้งกัน)
    email: EmailStr
    password: str = Field(min_length=6, max_length=100)


class DriverOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    license_no: str
    consent_given_at: datetime | None
    email: str | None = None
    has_face_embedding: bool = False


class DriverAccountCreate(BaseModel):
    """ตั้งบัญชี login ย้อนหลังให้คนขับที่ลงทะเบียนไว้ก่อนมีระบบ login (REQ-1.4)"""

    email: EmailStr
    password: str = Field(min_length=6, max_length=100)


class DriverPasswordReset(BaseModel):
    """Admin ตั้งรหัสผ่านใหม่ให้คนขับ (ยังไม่มี email service ในระบบ จึงให้ admin
    เป็นคนรีเซ็ตแทนการส่ง reset link ทางอีเมล)"""

    new_password: str = Field(min_length=6, max_length=100)
