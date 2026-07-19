"""ทดสอบ REQ-1.4: login, JWT, user enumeration protection"""


def test_login_success_returns_valid_jwt(client, admin_user):
    res = client.post("/api/auth/login", json={"email": "admin@test.app", "password": "admin123"})
    assert res.status_code == 200
    data = res.json()
    assert data["role"] == "admin"
    assert data["access_token"]
    assert data["driver_id"] is None


def test_login_wrong_password_rejected(client, admin_user):
    res = client.post("/api/auth/login", json={"email": "admin@test.app", "password": "wrong"})
    assert res.status_code == 401


def test_login_nonexistent_email_same_error_as_wrong_password(client, admin_user):
    """REQ-1.4 negative case: ต้องไม่เปิดเผยว่าอีเมลมีอยู่จริงหรือไม่ (กัน user enumeration)"""
    wrong_pw_res = client.post(
        "/api/auth/login", json={"email": "admin@test.app", "password": "wrong"}
    )
    no_such_user_res = client.post(
        "/api/auth/login", json={"email": "nobody@test.app", "password": "wrong"}
    )
    assert wrong_pw_res.status_code == no_such_user_res.status_code == 401
    assert wrong_pw_res.json()["detail"] == no_such_user_res.json()["detail"]


def test_driver_login_includes_driver_id_and_name(client, driver_with_account):
    driver, user = driver_with_account
    res = client.post("/api/auth/login", json={"email": user.email, "password": "driver123"})
    assert res.status_code == 200
    data = res.json()
    assert data["role"] == "driver"
    assert data["driver_id"] == str(driver.id)
    assert data["driver_name"] == driver.name


def test_protected_endpoint_rejects_missing_token(client):
    res = client.get("/api/drivers")
    assert res.status_code == 401


def test_protected_endpoint_rejects_garbage_token(client):
    res = client.get("/api/drivers", headers={"Authorization": "Bearer not-a-real-jwt"})
    assert res.status_code == 401
