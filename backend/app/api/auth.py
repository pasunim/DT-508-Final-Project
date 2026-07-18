from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.schemas.auth import LoginRequest, LoginResponse
from app.services.auth_service import AuthError, authenticate

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    try:
        return authenticate(db, payload.email, payload.password)
    except AuthError:
        # ข้อความทั่วไปที่ไม่เปิดเผยว่าอีเมลมีอยู่จริงหรือไม่ (REQ-1.4)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="อีเมลหรือรหัสผ่านไม่ถูกต้อง",
        )
