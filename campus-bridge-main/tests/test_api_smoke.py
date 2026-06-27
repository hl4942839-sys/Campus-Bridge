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


def test_forum_crud_category_filter_and_owner_permission(client):
    token = login(client, "user01", "user123456")
    categories_payload = assert_api_response(client.get("/api/forum/categories"), 200)
    category_id = categories_payload["data"][0]["id"]

    suffix = uuid4().hex[:8]
    create_payload = {
        "title": f"课程作业验收帖子 {suffix}",
        "content": "这是一条用于验证课程作业 CRUD 与分类关联查询的帖子。",
        "categoryId": str(category_id),
        "tags": "验收,CRUD",
        "status": "open",
    }
    payload = assert_api_response(client.post("/api/forum/posts", data=create_payload), 201)
    post_id = payload["data"]["id"]
    assert payload["data"]["category"]["id"] == category_id
    assert payload["data"]["status"] == "open"

    payload = assert_api_response(client.get(f"/api/forum/posts/{post_id}"), 200)
    assert payload["data"]["title"] == create_payload["title"]

    updated_title = f"课程作业验收帖子已编辑 {suffix}"
    payload = assert_api_response(
        client.patch(
            f"/api/forum/posts/{post_id}",
            json={
                "title": updated_title,
                "content": "编辑后仍然用于验证最小 CRUD 闭环。",
                "categoryId": category_id,
                "tags": "验收,CRUD,编辑",
                "status": "solved",
            },
        ),
        200,
    )
    assert payload["data"]["title"] == updated_title
    assert payload["data"]["status"] == "solved"

    filtered_payload = assert_api_response(client.get(f"/api/forum/posts?categoryId={category_id}&q={suffix}&page=1&pageSize=10"), 200)
    assert any(row["id"] == post_id for row in filtered_payload["data"]["posts"])
    assert filtered_payload["data"]["activeCategoryId"] == category_id

    with client.application.test_client() as other_client:
        other_token = login(other_client, "user02", "user123456")
        forbidden_payload = assert_api_response(
            other_client.patch(
                f"/api/forum/posts/{post_id}",
                json={
                    "title": "别人不能编辑",
                    "content": "非作者不应具备编辑权限。",
                    "categoryId": category_id,
                    "status": "open",
                },
                headers={"Authorization": f"Bearer {other_token}"},
            ),
            403,
        )
        assert forbidden_payload["error"]["code"] == "FORBIDDEN"

    assert token
    assert_api_response(client.delete(f"/api/forum/posts/{post_id}"), 200)
    assert_api_response(client.get(f"/api/forum/posts/{post_id}"), 404)
