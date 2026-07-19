"""
ทดสอบ authorization/IDOR ที่เคยเป็นช่องโหว่จริงและแก้ไปแล้ว (v2.7-2.9 ของ requirement.md)
เพื่อกัน regression ในอนาคต — ครอบคลุมเคสเดียวกับที่เคยทดสอบด้วย curl script ตลอด session
"""

import uuid

from tests.conftest import auth_headers


def _driver_headers(client, driver_email):
    return auth_headers(client, driver_email, "driver123")


def test_driver_cannot_list_all_drivers(client, driver_with_account):
    """REQ-7.4: GET /api/drivers ต้องเป็น operator/admin เท่านั้น กัน driver enumerate PII"""
    _, user = driver_with_account
    headers = _driver_headers(client, user.email)
    res = client.get("/api/drivers", headers=headers)
    assert res.status_code == 403


def test_admin_can_list_all_drivers(client, admin_user, driver_with_account):
    headers = auth_headers(client, "admin@test.app", "admin123")
    res = client.get("/api/drivers", headers=headers)
    assert res.status_code == 200


def test_driver_can_read_own_record(client, driver_with_account):
    driver, user = driver_with_account
    headers = _driver_headers(client, user.email)
    res = client.get(f"/api/drivers/{driver.id}", headers=headers)
    assert res.status_code == 200
    assert res.json()["id"] == str(driver.id)


def test_driver_cannot_read_other_driver_record(client, db_session, driver_with_account):
    """IDOR: driver A ไม่ควรอ่านข้อมูล driver B ได้ผ่าน GET /api/drivers/{id}"""
    _, user_a = driver_with_account

    from app.models import Driver, User
    from app.core.security import hash_password
    from datetime import datetime, timezone

    driver_b = Driver(
        id=uuid.uuid4(),
        name="คนขับ B",
        license_no=f"TEST-B-{uuid.uuid4().hex[:8]}",
        consent_given_at=datetime.now(timezone.utc),
    )
    db_session.add(driver_b)
    db_session.flush()
    user_b = User(
        email=f"driver-b-{driver_b.id}@test.app",
        password_hash=hash_password("driver123"),
        role="driver",
        driver_id=driver_b.id,
    )
    db_session.add(user_b)
    db_session.commit()

    headers = _driver_headers(client, user_a.email)
    res = client.get(f"/api/drivers/{driver_b.id}", headers=headers)
    assert res.status_code == 403


def test_driver_cannot_read_events_of_other_driver(client, driver_with_account):
    """REQ-7.4: GET /api/events ต้องเป็น operator/admin เท่านั้น"""
    _, user = driver_with_account
    headers = _driver_headers(client, user.email)
    res = client.get(f"/api/events?driver_id={uuid.uuid4()}", headers=headers)
    assert res.status_code == 403


def test_driver_cannot_read_reports(client, driver_with_account):
    _, user = driver_with_account
    headers = _driver_headers(client, user.email)
    res = client.get("/api/reports/drivers/summary", headers=headers)
    assert res.status_code == 403


def test_operator_can_read_reports(client, operator_user, driver_with_account):
    headers = auth_headers(client, "operator@test.app", "op123")
    res = client.get("/api/reports/drivers/summary", headers=headers)
    assert res.status_code == 200


def test_driver_cannot_post_event_to_other_drivers_trip(client, db_session, driver_with_account):
    """REQ-3.2/7.4: event forgery — driver A ไม่ควรสร้าง event ลง trip ของ driver B ได้"""
    driver_a, user_a = driver_with_account

    from app.models import Driver, Trip, User
    from app.core.security import hash_password
    from datetime import datetime, timezone

    driver_b = Driver(
        id=uuid.uuid4(),
        name="คนขับ B",
        license_no=f"TEST-B2-{uuid.uuid4().hex[:8]}",
        consent_given_at=datetime.now(timezone.utc),
    )
    db_session.add(driver_b)
    db_session.flush()
    trip_b = Trip(driver_id=driver_b.id)
    db_session.add(trip_b)
    db_session.commit()

    headers = _driver_headers(client, user_a.email)
    res = client.post(
        "/api/events",
        json={"trip_id": str(trip_b.id), "severity": "critical", "ear_value": 0.05},
        headers=headers,
    )
    assert res.status_code == 403


def test_driver_can_post_event_to_own_trip(client, driver_with_account):
    driver, user = driver_with_account
    headers = _driver_headers(client, user.email)

    trip_res = client.post("/api/trips/start", json={}, headers=headers)
    assert trip_res.status_code == 201
    trip_id = trip_res.json()["id"]

    event_res = client.post(
        "/api/events",
        json={"trip_id": trip_id, "severity": "warn", "ear_value": 0.2},
        headers=headers,
    )
    assert event_res.status_code == 201


def test_driver_cannot_start_trip_as_another_driver(client, db_session, driver_with_account):
    """REQ-1.3: driver_id ต้องมาจาก JWT เท่านั้น กันปลอมเป็นคนอื่นตอนเริ่มทริป"""
    _, user_a = driver_with_account

    from app.models import Driver
    from datetime import datetime, timezone

    driver_b = Driver(
        id=uuid.uuid4(),
        name="คนขับ B",
        license_no=f"TEST-B3-{uuid.uuid4().hex[:8]}",
        consent_given_at=datetime.now(timezone.utc),
    )
    db_session.add(driver_b)
    db_session.commit()

    headers = _driver_headers(client, user_a.email)
    res = client.post("/api/trips/start", json={"driver_id": str(driver_b.id)}, headers=headers)
    assert res.status_code == 201
    # ต้องได้ trip ของ driver_a (จาก token) ไม่ใช่ driver_b (จาก body ที่ปลอมมา)
    assert res.json()["driver_id"] != str(driver_b.id)
