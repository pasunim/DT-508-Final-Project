from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWTError

from app.core.security import decode_access_token

bearer_scheme = HTTPBearer(auto_error=False)


def require_auth(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict:
    """
    ตรวจ JWT จาก Authorization: Bearer header (ตาม NFR-5 / REQ-7.4)
    - ไม่มี token → 401
    - token ไม่ถูกต้อง/หมดอายุ → 401
    คืน payload (sub, role) ถ้าผ่าน
    """
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="ต้องเข้าสู่ระบบก่อน",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        return decode_access_token(credentials.credentials)
    except PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="token ไม่ถูกต้องหรือหมดอายุ",
            headers={"WWW-Authenticate": "Bearer"},
        )


def require_admin(payload: dict = Depends(require_auth)) -> dict:
    """ต้องเป็น role admin เท่านั้น (สำหรับ endpoint จัดการคนขับ/rule model)"""
    if payload.get("role") != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="ต้องมีสิทธิ์ admin",
        )
    return payload


def require_operator(payload: dict = Depends(require_auth)) -> dict:
    """ต้องเป็น role admin หรือ operator (สำหรับ endpoint ควบคุมศูนย์ เช่น ส่งข้อความหาคนขับ)"""
    if payload.get("role") not in ("admin", "operator"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="ต้องมีสิทธิ์ admin หรือ operator",
        )
    return payload
