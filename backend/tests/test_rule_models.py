"""ทดสอบ REQ-6.1/6.2/6.3: rule model upload/validate/activate"""

import json

from tests.conftest import auth_headers

VALID_MODEL_JSON = json.dumps(
    {
        "modelTopology": {"class_name": "Sequential", "config": {}},
        "weightsManifest": [{"paths": ["weights.bin"], "weights": []}],
        "format": "layers-model",
    }
).encode()


def _upload(client, headers, name="test-model", model_json=VALID_MODEL_JSON, weights=b"\x00\x01\x02\x03"):
    return client.post(
        "/api/rule-models",
        data={"name": name},
        files={
            "model_json": ("model.json", model_json, "application/json"),
            "weights": ("weights.bin", weights, "application/octet-stream"),
        },
        headers=headers,
    )


def test_upload_requires_admin(client, driver_with_account):
    _, user = driver_with_account
    headers = auth_headers(client, user.email, "driver123")
    res = _upload(client, headers)
    assert res.status_code == 403


def test_upload_valid_model_succeeds(client, admin_user):
    headers = auth_headers(client, "admin@test.app", "admin123")
    res = _upload(client, headers)
    assert res.status_code == 201
    assert res.json()["is_active"] is False


def test_upload_rejects_invalid_json(client, admin_user):
    headers = auth_headers(client, "admin@test.app", "admin123")
    res = _upload(client, headers, model_json=b"this is not { valid json")
    assert res.status_code == 400


def test_upload_rejects_json_missing_model_topology(client, admin_user):
    headers = auth_headers(client, "admin@test.app", "admin123")
    bad_json = json.dumps({"weightsManifest": []}).encode()
    res = _upload(client, headers, model_json=bad_json)
    assert res.status_code == 400


def test_activate_deactivates_previously_active_model(client, admin_user):
    headers = auth_headers(client, "admin@test.app", "admin123")
    model_a = _upload(client, headers, name="model-a").json()
    model_b = _upload(client, headers, name="model-b").json()

    client.post(f"/api/rule-models/{model_a['id']}/activate", headers=headers)
    client.post(f"/api/rule-models/{model_b['id']}/activate", headers=headers)

    models = client.get("/api/rule-models", headers=headers).json()
    active = [m for m in models if m["is_active"]]
    assert len(active) == 1
    assert active[0]["id"] == model_b["id"]


def test_active_model_json_endpoint_returns_404_when_none_active(client, admin_user):
    headers = auth_headers(client, "admin@test.app", "admin123")
    res = client.get("/api/rule-models/active/model.json", headers=headers)
    assert res.status_code == 404


def test_active_model_json_endpoint_serves_active_model(client, admin_user):
    headers = auth_headers(client, "admin@test.app", "admin123")
    model = _upload(client, headers).json()
    client.post(f"/api/rule-models/{model['id']}/activate", headers=headers)

    res = client.get("/api/rule-models/active/model.json", headers=headers)
    assert res.status_code == 200
    assert res.json()["modelTopology"]["class_name"] == "Sequential"
