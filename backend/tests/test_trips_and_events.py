"""ทดสอบ trip lifecycle + event validation (REQ-3.2/5.1/5.3)"""

from tests.conftest import auth_headers


def test_start_trip_is_idempotent_for_active_trip(client, driver_with_account):
    """เดิมเคยเป็นบั๊ก: เรียก start ซ้ำตอนยังไม่จบทริป error แทนที่จะ resume"""
    _, user = driver_with_account
    headers = auth_headers(client, user.email, "driver123")

    first = client.post("/api/trips/start", json={}, headers=headers)
    second = client.post("/api/trips/start", json={}, headers=headers)

    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["id"] == second.json()["id"]  # resume ทริปเดิม ไม่สร้างซ้ำ


def test_end_trip_then_start_creates_new_trip(client, driver_with_account):
    _, user = driver_with_account
    headers = auth_headers(client, user.email, "driver123")

    first = client.post("/api/trips/start", json={}, headers=headers)
    client.post(f"/api/trips/{first.json()['id']}/end", headers=headers)
    second = client.post("/api/trips/start", json={}, headers=headers)

    assert first.json()["id"] != second.json()["id"]


def test_end_already_ended_trip_returns_400(client, driver_with_account):
    _, user = driver_with_account
    headers = auth_headers(client, user.email, "driver123")
    trip = client.post("/api/trips/start", json={}, headers=headers).json()
    client.post(f"/api/trips/{trip['id']}/end", headers=headers)
    res = client.post(f"/api/trips/{trip['id']}/end", headers=headers)
    assert res.status_code == 400


def test_event_rejects_invalid_severity(client, driver_with_account):
    _, user = driver_with_account
    headers = auth_headers(client, user.email, "driver123")
    trip = client.post("/api/trips/start", json={}, headers=headers).json()
    res = client.post(
        "/api/events",
        json={"trip_id": trip["id"], "severity": "not-a-real-severity"},
        headers=headers,
    )
    assert res.status_code == 400


def test_event_rejects_nonexistent_trip(client, driver_with_account):
    import uuid

    _, user = driver_with_account
    headers = auth_headers(client, user.email, "driver123")
    res = client.post(
        "/api/events",
        json={"trip_id": str(uuid.uuid4()), "severity": "warn"},
        headers=headers,
    )
    assert res.status_code == 400


def test_event_stores_head_pose_value(client, driver_with_account):
    """REQ-2.4: head_pose_value ต้องถูกบันทึกจริง ไม่ใช่ NULL เสมอ"""
    _, user = driver_with_account
    headers = auth_headers(client, user.email, "driver123")
    trip = client.post("/api/trips/start", json={}, headers=headers).json()
    res = client.post(
        "/api/events",
        json={"trip_id": trip["id"], "severity": "warn", "ear_value": 0.2, "head_pose_value": 0.34},
        headers=headers,
    )
    assert res.status_code == 201
    assert res.json()["head_pose_value"] == 0.34


def test_operator_can_filter_events_by_severity(client, operator_user, driver_with_account):
    _, user = driver_with_account
    driver_headers = auth_headers(client, user.email, "driver123")
    trip = client.post("/api/trips/start", json={}, headers=driver_headers).json()
    client.post(
        "/api/events", json={"trip_id": trip["id"], "severity": "warn"}, headers=driver_headers
    )
    client.post(
        "/api/events", json={"trip_id": trip["id"], "severity": "critical"}, headers=driver_headers
    )

    op_headers = auth_headers(client, "operator@test.app", "op123")
    res = client.get("/api/events?severity=critical", headers=op_headers)
    assert res.status_code == 200
    assert all(e["severity"] == "critical" for e in res.json())
    assert len(res.json()) >= 1


def test_reports_summary_shows_zero_for_driver_with_no_trips(client, operator_user, driver_with_account):
    """REQ-5.2 negative case: คนขับที่ยังไม่เคยมีทริปต้องแสดง 0 ไม่ใช่ error/ค่าว่าง"""
    driver, _ = driver_with_account
    headers = auth_headers(client, "operator@test.app", "op123")
    res = client.get("/api/reports/drivers/summary", headers=headers)
    assert res.status_code == 200
    row = next(r for r in res.json() if r["driver_id"] == str(driver.id))
    assert row["trip_count"] == 0
    assert row["event_count"] == 0
