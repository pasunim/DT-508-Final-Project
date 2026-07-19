"""ทดสอบ REQ-1.1/1.3/1.5/7.3: face embedding enroll/verify/delete"""

import random

from tests.conftest import auth_headers


def _embedding(seed: int) -> list[float]:
    rng = random.Random(seed)
    return [rng.gauss(0, 1) for _ in range(128)]


def test_enroll_face_requires_admin(client, driver_with_account):
    driver, user = driver_with_account
    headers = auth_headers(client, user.email, "driver123")
    res = client.post(
        f"/api/drivers/{driver.id}/face", json={"embedding": _embedding(1)}, headers=headers
    )
    assert res.status_code == 403


def test_enroll_face_rejects_wrong_dimension(client, admin_user, driver_with_account):
    driver, _ = driver_with_account
    headers = auth_headers(client, "admin@test.app", "admin123")
    res = client.post(
        f"/api/drivers/{driver.id}/face", json={"embedding": [0.1, 0.2, 0.3]}, headers=headers
    )
    assert res.status_code == 422  # pydantic validation ปฏิเสธก่อนถึง business logic


def test_enroll_then_verify_same_face_matches(client, admin_user, driver_with_account):
    driver, user = driver_with_account
    admin_headers = auth_headers(client, "admin@test.app", "admin123")
    embedding = _embedding(42)

    enroll_res = client.post(
        f"/api/drivers/{driver.id}/face", json={"embedding": embedding}, headers=admin_headers
    )
    assert enroll_res.status_code == 201

    driver_headers = auth_headers(client, user.email, "driver123")
    # ใบหน้าเดียวกัน + noise เล็กน้อย (จำลอง capture คนละครั้ง) ต้อง matched
    noisy = [x + random.Random(1).gauss(0, 0.01) for x in embedding]
    verify_res = client.post(
        f"/api/drivers/{driver.id}/face/verify", json={"embedding": noisy}, headers=driver_headers
    )
    assert verify_res.status_code == 200
    assert verify_res.json()["matched"] is True


def test_verify_different_face_does_not_match(client, admin_user, driver_with_account):
    driver, user = driver_with_account
    admin_headers = auth_headers(client, "admin@test.app", "admin123")
    client.post(
        f"/api/drivers/{driver.id}/face", json={"embedding": _embedding(42)}, headers=admin_headers
    )

    driver_headers = auth_headers(client, user.email, "driver123")
    different_face = _embedding(999)
    verify_res = client.post(
        f"/api/drivers/{driver.id}/face/verify",
        json={"embedding": different_face},
        headers=driver_headers,
    )
    assert verify_res.status_code == 200
    assert verify_res.json()["matched"] is False


def test_driver_cannot_verify_as_another_driver(client, db_session, admin_user, driver_with_account):
    """REQ-1.3: กันคนขับปลอมยืนยันใบหน้าแทนคนอื่น"""
    driver_a, user_a = driver_with_account
    admin_headers = auth_headers(client, "admin@test.app", "admin123")

    from app.models import Driver, User
    from app.core.security import hash_password
    from datetime import datetime, timezone
    import uuid

    driver_b = Driver(
        id=uuid.uuid4(),
        name="คนขับ B",
        license_no=f"TEST-FB-{uuid.uuid4().hex[:8]}",
        consent_given_at=datetime.now(timezone.utc),
    )
    db_session.add(driver_b)
    db_session.flush()
    user_b = User(
        email=f"driver-fb-{driver_b.id}@test.app",
        password_hash=hash_password("driver123"),
        role="driver",
        driver_id=driver_b.id,
    )
    db_session.add(user_b)
    db_session.commit()

    client.post(
        f"/api/drivers/{driver_b.id}/face", json={"embedding": _embedding(7)}, headers=admin_headers
    )

    headers_a = auth_headers(client, user_a.email, "driver123")
    res = client.post(
        f"/api/drivers/{driver_b.id}/face/verify",
        json={"embedding": _embedding(7)},
        headers=headers_a,
    )
    assert res.status_code == 403


def test_delete_face_then_verify_fails(client, admin_user, driver_with_account):
    """REQ-1.5: right to be forgotten — ลบแล้ว verify ด้วยใบหน้าเดิมต้องไม่ match อีก"""
    driver, user = driver_with_account
    admin_headers = auth_headers(client, "admin@test.app", "admin123")
    embedding = _embedding(11)
    client.post(f"/api/drivers/{driver.id}/face", json={"embedding": embedding}, headers=admin_headers)

    delete_res = client.delete(f"/api/drivers/{driver.id}/face", headers=admin_headers)
    assert delete_res.status_code == 204

    driver_headers = auth_headers(client, user.email, "driver123")
    verify_res = client.post(
        f"/api/drivers/{driver.id}/face/verify", json={"embedding": embedding}, headers=driver_headers
    )
    assert verify_res.json()["matched"] is False


def test_delete_face_twice_returns_404(client, admin_user, driver_with_account):
    driver, _ = driver_with_account
    admin_headers = auth_headers(client, "admin@test.app", "admin123")
    res = client.delete(f"/api/drivers/{driver.id}/face", headers=admin_headers)
    assert res.status_code == 404  # ไม่เคย enroll มาก่อน ไม่มีอะไรให้ลบ


def test_enroll_requires_consent(client, db_session, admin_user):
    """REQ-1.2: ห้าม enroll ใบหน้าถ้าคนขับยังไม่ได้ให้ consent"""
    from app.models import Driver
    import uuid

    driver = Driver(id=uuid.uuid4(), name="ไม่ยินยอม", license_no=f"NOCONSENT-{uuid.uuid4().hex[:8]}")
    db_session.add(driver)
    db_session.commit()

    admin_headers = auth_headers(client, "admin@test.app", "admin123")
    res = client.post(
        f"/api/drivers/{driver.id}/face", json={"embedding": _embedding(3)}, headers=admin_headers
    )
    assert res.status_code == 400
