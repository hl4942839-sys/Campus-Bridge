import pytest
import shutil
from pathlib import Path
from uuid import uuid4

from app import create_app
from config import Config


@pytest.fixture()
def app(tmp_path):
    source_db = Path(__file__).resolve().parents[1] / "campus_bridge.sqlite3"
    test_db = tmp_path / f"campus-bridge-test-{uuid4().hex}.sqlite3"
    shutil.copyfile(source_db, test_db)

    class TestConfig(Config):
        SQLALCHEMY_DATABASE_URI = f"sqlite:///{test_db}"
        TESTING = True
        EMAIL_CODE_TEST_ECHO = True

    return create_app(TestConfig)


@pytest.fixture()
def client(app):
    with app.test_client() as test_client:
        yield test_client


def assert_api_response(response, status_code):
    assert response.status_code == status_code
    assert response.is_json
    payload = response.get_json()
    assert sorted(payload.keys()) == ["data", "error", "message"]
    return payload


def login(client, username, password):
    response = client.post("/api/auth/login", json={"username": username, "password": password, "remember": False})
    payload = assert_api_response(response, 200)
    assert payload["data"]["user"]["username"] == username
    assert payload["data"]["accessToken"]
    return payload["data"]["accessToken"]


def test_api_auth_and_permissions(client):
    preflight = client.options(
        "/api/forum/posts",
        headers={
            "Origin": "http://localhost:4200",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "Authorization",
        },
    )
    assert preflight.status_code == 200
    assert preflight.headers["Access-Control-Allow-Origin"] == "http://localhost:4200"
    assert "Authorization" in preflight.headers["Access-Control-Allow-Headers"]

    payload = assert_api_response(client.get("/api/forum/posts"), 401)
    assert payload["error"]["code"] == "UNAUTHORIZED"

    payload = assert_api_response(client.get("/api/not-found-route"), 404)
    assert payload["error"]["code"] == "NOT_FOUND"

    login(client, "user01", "user123456")
    assert_api_response(client.get("/api/forum/posts?page=1&pageSize=5"), 200)
    assert_api_response(client.get("/api/courses?page=1&pageSize=5"), 200)

    payload = assert_api_response(client.get("/api/admin/dashboard"), 403)
    assert payload["error"]["code"] == "FORBIDDEN"


def test_jwt_bearer_token_can_call_api(app):
    with app.test_client() as login_client:
        token = login(login_client, "user01", "user123456")

    with app.test_client() as api_client:
        response = api_client.get("/api/forum/posts?page=1&pageSize=5", headers={"Authorization": f"Bearer {token}"})
        payload = assert_api_response(response, 200)
        assert "posts" in payload["data"]
        assert "pagination" in payload["data"]


def test_admin_dashboard_and_analytics(client):
    login(client, "admin", "admin123456")
    assert_api_response(client.get("/api/admin/dashboard"), 200)
    payload = assert_api_response(client.get("/api/admin/analytics"), 200)
    assert "kpis" in payload["data"]
    assert "exports" in payload["data"]


def test_email_verified_register_reset_and_change_password(client):
    suffix = uuid4().hex[:10]
    email = f"new-student-{suffix}@example.com"
    username = f"email_user_{suffix}"
    response = client.post("/api/auth/register/code", json={"email": email})
    payload = assert_api_response(response, 200)
    register_code = payload["data"]["devCode"]

    response = client.post(
        "/api/auth/register",
        json={
            "username": username,
            "email": email,
            "code": register_code,
            "password": "newpass123",
            "confirmPassword": "newpass123",
        },
    )
    payload = assert_api_response(response, 201)
    assert payload["data"]["user"]["email"] == email
    assert payload["data"]["user"]["nickname"].startswith("校园同学")

    response = client.post("/api/auth/password-reset/code", json={"email": email})
    payload = assert_api_response(response, 200)
    reset_code = payload["data"]["devCode"]

    response = client.post(
        "/api/auth/password-reset",
        json={
            "email": email,
            "code": reset_code,
            "newPassword": "resetpass123",
            "confirmPassword": "resetpass123",
        },
    )
    assert_api_response(response, 200)
    login(client, username, "resetpass123")

    response = client.post("/api/profiles/me/password-code")
    payload = assert_api_response(response, 200)
    change_code = payload["data"]["devCode"]

    response = client.post(
        "/api/profiles/me/password",
        json={
            "oldPassword": "resetpass123",
            "newPassword": "changedpass123",
            "confirmPassword": "changedpass123",
            "emailCode": change_code,
        },
    )
    assert_api_response(response, 200)
