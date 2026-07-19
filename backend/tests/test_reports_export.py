"""ทดสอบ REQ-5.4/6.x: reports CSV/PDF export"""

from tests.conftest import auth_headers


def test_events_csv_requires_operator(client, driver_with_account):
    _, user = driver_with_account
    headers = auth_headers(client, user.email, "driver123")
    res = client.get("/api/reports/events.csv", headers=headers)
    assert res.status_code == 403


def test_events_csv_returns_header_only_when_no_data(client, operator_user):
    headers = auth_headers(client, "operator@test.app", "op123")
    res = client.get("/api/reports/events.csv", headers=headers)
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/csv")
    lines = res.text.strip().splitlines()
    assert lines[0] == "event_id,trip_id,driver_name,severity,ear_value,mar_value,head_pose_value,created_at"
    assert len(lines) == 1  # ไม่มี event เลย ต้องมีแค่ header


def test_events_csv_includes_created_event(client, operator_user, driver_with_account):
    _, user = driver_with_account
    driver_headers = auth_headers(client, user.email, "driver123")
    trip = client.post("/api/trips/start", json={}, headers=driver_headers).json()
    client.post(
        "/api/events",
        json={"trip_id": trip["id"], "severity": "critical", "ear_value": 0.05},
        headers=driver_headers,
    )

    op_headers = auth_headers(client, "operator@test.app", "op123")
    res = client.get("/api/reports/events.csv", headers=op_headers)
    lines = res.text.strip().splitlines()
    assert len(lines) == 2
    assert "critical" in lines[1]


def test_events_csv_filters_by_driver_id(client, operator_user, driver_with_account):
    _, user = driver_with_account
    driver_headers = auth_headers(client, user.email, "driver123")
    trip = client.post("/api/trips/start", json={}, headers=driver_headers).json()
    client.post(
        "/api/events", json={"trip_id": trip["id"], "severity": "warn"}, headers=driver_headers
    )

    op_headers = auth_headers(client, "operator@test.app", "op123")
    res = client.get(
        f"/api/reports/events.csv?driver_id={user.driver_id}", headers=op_headers
    )
    assert res.status_code == 200
    lines = res.text.strip().splitlines()
    assert len(lines) == 2


def test_events_csv_rejects_invalid_uuid(client, operator_user):
    headers = auth_headers(client, "operator@test.app", "op123")
    res = client.get("/api/reports/events.csv?driver_id=not-a-uuid", headers=headers)
    assert res.status_code == 422


def test_drivers_summary_pdf_requires_operator(client, driver_with_account):
    _, user = driver_with_account
    headers = auth_headers(client, user.email, "driver123")
    res = client.get("/api/reports/drivers/summary.pdf", headers=headers)
    assert res.status_code == 403


def test_drivers_summary_pdf_returns_pdf_bytes(client, operator_user, driver_with_account):
    headers = auth_headers(client, "operator@test.app", "op123")
    res = client.get("/api/reports/drivers/summary.pdf", headers=headers)
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    assert res.content.startswith(b"%PDF")


def test_drivers_summary_includes_severity_breakdown(client, operator_user, driver_with_account):
    _, user = driver_with_account
    driver_headers = auth_headers(client, user.email, "driver123")
    trip = client.post("/api/trips/start", json={}, headers=driver_headers).json()
    client.post(
        "/api/events", json={"trip_id": trip["id"], "severity": "critical"}, headers=driver_headers
    )

    op_headers = auth_headers(client, "operator@test.app", "op123")
    res = client.get("/api/reports/drivers/summary", headers=op_headers)
    assert res.status_code == 200
    row = next(r for r in res.json() if r["driver_id"] == str(user.driver_id))
    assert row["critical_count"] == 1
    assert row["watch_count"] == 0
    assert row["warn_count"] == 0
    assert row["event_count"] == 1


def test_driver_history_requires_operator(client, driver_with_account):
    _, user = driver_with_account
    headers = auth_headers(client, user.email, "driver123")
    res = client.get(f"/api/reports/drivers/{user.driver_id}/history", headers=headers)
    assert res.status_code == 403


def test_driver_history_404_for_unknown_driver(client, operator_user):
    headers = auth_headers(client, "operator@test.app", "op123")
    res = client.get(
        "/api/reports/drivers/00000000-0000-0000-0000-000000000000/history", headers=headers
    )
    assert res.status_code == 404


def test_driver_history_rejects_out_of_range_days(client, operator_user, driver_with_account):
    _, user = driver_with_account
    headers = auth_headers(client, "operator@test.app", "op123")
    res = client.get(
        f"/api/reports/drivers/{user.driver_id}/history?days=0", headers=headers
    )
    assert res.status_code == 400


def test_driver_history_fills_missing_days_with_zero(client, operator_user, driver_with_account):
    _, user = driver_with_account
    headers = auth_headers(client, "operator@test.app", "op123")
    res = client.get(
        f"/api/reports/drivers/{user.driver_id}/history?days=7", headers=headers
    )
    assert res.status_code == 200
    body = res.json()
    assert body["driver_id"] == str(user.driver_id)
    assert len(body["days"]) == 7
    assert all(d["event_count"] == 0 for d in body["days"])


def test_driver_history_counts_todays_event(client, operator_user, driver_with_account):
    _, user = driver_with_account
    driver_headers = auth_headers(client, user.email, "driver123")
    trip = client.post("/api/trips/start", json={}, headers=driver_headers).json()
    client.post(
        "/api/events", json={"trip_id": trip["id"], "severity": "warn"}, headers=driver_headers
    )

    op_headers = auth_headers(client, "operator@test.app", "op123")
    res = client.get(
        f"/api/reports/drivers/{user.driver_id}/history?days=7", headers=op_headers
    )
    body = res.json()
    today_row = body["days"][-1]
    assert today_row["event_count"] == 1
    assert today_row["warn_count"] == 1
    assert today_row["trip_count"] == 1
