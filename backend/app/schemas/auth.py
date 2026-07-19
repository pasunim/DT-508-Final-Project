from pydantic import BaseModel, EmailStr


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    email: str
    driver_id: str | None = None
    # ชื่อคนขับ (ถ้าเป็นบัญชี driver) เพื่อแสดงชื่อจริงแทนอีเมลใน driver-client
    driver_name: str | None = None
