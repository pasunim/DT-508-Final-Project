"""
Fixture หลักของ test suite — ใช้ PostgreSQL จริง (ต้องมี pgvector extension) ไม่ mock DB
เพราะโปรเจกต์นี้ยึดหลัก "ทดสอบด้วยของจริง" มาตลอด (queries ที่ผูกกับ pgvector/
euclidean distance ทดสอบด้วย mock ไม่ได้อยู่แล้ว)

รันด้วย: TEST_DATABASE_URL=postgresql+psycopg://test:test@localhost:5433/driveguard_test pytest
(ค่า default ชี้ไปที่ docker run pgvector/pgvector:pg18 บน port 5433 — ดู README.md)
"""

import os
import uuid
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

os.environ.setdefault(
    "DATABASE_URL",
    os.environ.get(
        "TEST_DATABASE_URL",
        "postgresql+psycopg://test:test@localhost:5433/driveguard_test",
    ),
)
os.environ.setdefault("JWT_SECRET", "test-secret-not-for-production-but-long-enough-32-bytes")

from app.core.db import Base
from app.core.security import hash_password
from app.models import Driver, User


@pytest.fixture(scope="session")
def engine():
    db_url = os.environ["DATABASE_URL"]
    eng = create_engine(db_url)
    with eng.begin() as conn:
        conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
    Base.metadata.drop_all(eng)  # เริ่มจาก schema ว่างเสมอ กัน state ค้างจากรันครั้งก่อน
    Base.metadata.create_all(eng)
    yield eng
    eng.dispose()


@pytest.fixture
def db_session(engine):
    """แต่ละ test ได้ transaction แยก แล้ว rollback ทิ้งหลังจบ — เร็วและไม่ปนกันข้าม test"""
    connection = engine.connect()
    transaction = connection.begin()
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=connection)
    session = SessionLocal()
    yield session
    session.close()
    transaction.rollback()
    connection.close()


@pytest.fixture
def client(db_session):
    """TestClient ที่ผูก get_db เข้ากับ transaction ของ test นี้โดยเฉพาะ"""
    from app.core.db import get_db
    from app.main import app

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def admin_user(db_session):
    user = User(email="admin@test.app", password_hash=hash_password("admin123"), role="admin")
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def operator_user(db_session):
    user = User(email="operator@test.app", password_hash=hash_password("op123"), role="operator")
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def driver_with_account(db_session):
    """คนขับที่มีบัญชี login แล้ว (ยังไม่มี face embedding)"""
    driver = Driver(
        id=uuid.uuid4(),
        name="ทดสอบ ขับดี",
        license_no=f"TEST-{uuid.uuid4().hex[:8]}",
        consent_given_at=datetime.now(timezone.utc),
    )
    db_session.add(driver)
    db_session.flush()
    user = User(
        email=f"driver-{driver.id}@test.app",
        password_hash=hash_password("driver123"),
        role="driver",
        driver_id=driver.id,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(driver)
    return driver, user


def auth_headers(client: TestClient, email: str, password: str) -> dict:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
