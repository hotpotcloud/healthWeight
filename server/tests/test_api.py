"""后端接口回归测试：使用独立 SQLite 测试库，不污染开发数据。"""

import os
from datetime import date, timedelta

# 必须在 import app.* 之前设置，确保 engine 绑定到测试库
_TEST_DB = "./_test_health_weight.db"
if os.path.exists(_TEST_DB):
    os.remove(_TEST_DB)
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB}"
os.environ["SECRET_KEY"] = "test-only-secret-key-0123456789abcdef0123456789"
os.environ["WECHAT_APPID"] = ""
os.environ["WECHAT_SECRET"] = ""
os.environ["ADMIN_USERNAME"] = "admin"
os.environ["ADMIN_PASSWORD"] = "admin123"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.seed import ensure_admin, seed_demo_data  # noqa: E402


@pytest.fixture(scope="module")
def client():
    init_db()
    ensure_admin()
    seed_demo_data()
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="module")
def user_token(client):
    resp = client.post(
        "/api/auth/wx-login",
        json={"code": "pytest_user", "nickname": "测试用户"},
    )
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


@pytest.fixture(scope="module")
def admin_token(client):
    resp = client.post(
        "/api/auth/admin-login",
        json={"username": "admin", "password": "admin123"},
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["user"]["role"] == "admin"
    return resp.json()["access_token"]


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_health(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "app": "health-weight", "version": "0.1.0"}


def test_unauthenticated_is_rejected(client):
    assert client.get("/api/weights").status_code == 401
    assert client.get("/api/auth/me").status_code == 401


def test_wx_login_and_me(client, user_token):
    resp = client.get("/api/auth/me", headers=auth(user_token))
    assert resp.status_code == 200
    body = resp.json()
    assert body["role"] == "user"
    assert body["openid"] == "mock_pytest_user"
    assert body["nickname"] == "测试用户"


def test_update_profile(client, user_token):
    resp = client.put(
        "/api/users/me",
        headers=auth(user_token),
        json={"height_cm": 170.0, "target_weight_kg": 60.0, "gender": "male"},
    )
    assert resp.status_code == 200
    assert resp.json()["height_cm"] == 170.0
    assert resp.json()["target_weight_kg"] == 60.0
    assert resp.json()["gender"] == "male"


def test_weight_crud_and_idempotency(client, user_token):
    day = date.today().isoformat()
    first = client.post(
        "/api/weights",
        headers=auth(user_token),
        json={"weight_kg": 70.0, "recorded_date": day, "note": "第一次"},
    )
    assert first.status_code == 201
    record_id = first.json()["id"]

    second = client.post(
        "/api/weights",
        headers=auth(user_token),
        json={"weight_kg": 69.5, "recorded_date": day},
    )
    assert second.status_code == 201
    assert second.json()["id"] == record_id, "同一天重复提交应覆盖而非新增"

    listed = client.get("/api/weights", headers=auth(user_token))
    assert listed.status_code == 200
    assert listed.json()["total"] == 1
    assert listed.json()["items"][0]["weight_kg"] == 69.5

    trend = client.get("/api/weights/trend?days=30", headers=auth(user_token))
    assert trend.status_code == 200
    assert trend.json()["latest_kg"] == 69.5
    assert trend.json()["target_kg"] == 60.0

    assert client.delete(f"/api/weights/{record_id}", headers=auth(user_token)).status_code == 204
    assert client.get("/api/weights", headers=auth(user_token)).json()["total"] == 0


def test_checkin_and_streak(client, user_token):
    today = date.today()
    for offset in (2, 1, 0):
        day = (today - timedelta(days=offset)).isoformat()
        resp = client.post(
            "/api/checkins",
            headers=auth(user_token),
            json={"checkin_date": day, "mood": "good", "diet_note": "清淡饮食"},
        )
        assert resp.status_code == 201
    listed = client.get("/api/checkins", headers=auth(user_token))
    assert listed.status_code == 200
    assert listed.json()["total"] == 3
    assert listed.json()["streak"] == 3
    assert listed.json()["today_checked"] is True


def test_content_read(client, user_token):
    recipes = client.get("/api/recipes", headers=auth(user_token))
    assert recipes.status_code == 200
    assert recipes.json()["total"] == 8
    assert all(item["is_published"] for item in recipes.json()["items"][:20])

    breakfast = client.get("/api/recipes?category=breakfast", headers=auth(user_token))
    assert breakfast.status_code == 200
    assert all(i["category"] == "breakfast" for i in breakfast.json()["items"])

    exercises = client.get("/api/exercises", headers=auth(user_token))
    assert exercises.status_code == 200
    assert exercises.json()["total"] == 6


def test_plan_today(client, user_token):
    resp = client.get("/api/plans/today", headers=auth(user_token))
    assert resp.status_code == 200
    body = resp.json()
    assert set(body["recipes"]) == {"breakfast", "lunch", "dinner", "snack"}
    assert body["recipes"]["breakfast"] is not None
    assert 0 < len(body["exercises"]) <= 3
    assert body["today_checked"] is True
    assert body["target_weight_kg"] == 60.0


def test_normal_user_cannot_write_content(client, user_token):
    resp = client.post(
        "/api/recipes",
        headers=auth(user_token),
        json={"title": "越权测试", "category": "lunch"},
    )
    assert resp.status_code == 403


def test_admin_login_failure(client):
    resp = client.post(
        "/api/auth/admin-login",
        json={"username": "admin", "password": "wrong-password"},
    )
    assert resp.status_code == 401


def test_admin_stats_and_users(client, admin_token):
    stats = client.get("/api/stats/overview", headers=auth(admin_token))
    assert stats.status_code == 200
    for key in (
        "user_count", "checkin_count", "today_checkin_count",
        "weight_record_count", "recipe_count", "exercise_count",
        "avg_weight_kg", "recent_checkins",
    ):
        assert key in stats.json()
    assert stats.json()["recipe_count"] == 8

    users = client.get("/api/users", headers=auth(admin_token))
    assert users.status_code == 200
    assert users.json()["total"] >= 2


def test_admin_recipe_crud(client, admin_token):
    created = client.post(
        "/api/recipes",
        headers=auth(admin_token),
        json={"title": "测试食谱", "category": "snack", "calories": 100, "emoji": "🍎"},
    )
    assert created.status_code == 201
    recipe_id = created.json()["id"]

    updated = client.put(
        f"/api/recipes/{recipe_id}",
        headers=auth(admin_token),
        json={"title": "测试食谱（改）", "is_published": False},
    )
    assert updated.status_code == 200
    assert updated.json()["title"] == "测试食谱（改）"
    assert updated.json()["is_published"] is False

    unpublished = client.get(
        "/api/recipes?published_only=false", headers=auth(admin_token)
    )
    assert any(i["id"] == recipe_id for i in unpublished.json()["items"])

    assert client.delete(f"/api/recipes/{recipe_id}", headers=auth(admin_token)).status_code == 204
    assert client.get(f"/api/recipes/{recipe_id}", headers=auth(admin_token)).status_code == 404


def test_admin_exercise_crud(client, admin_token):
    created = client.post(
        "/api/exercises",
        headers=auth(admin_token),
        json={"title": "测试运动", "category": "cardio", "intensity": "low"},
    )
    assert created.status_code == 201
    exercise_id = created.json()["id"]
    assert client.delete(f"/api/exercises/{exercise_id}", headers=auth(admin_token)).status_code == 204


def test_validation_errors(client, user_token):
    assert client.post(
        "/api/weights", headers=auth(user_token), json={"weight_kg": 5}
    ).status_code == 422
    assert client.post(
        "/api/recipes",
        headers={"Authorization": "Bearer invalid-token"},
        json={},
    ).status_code == 401
    assert client.post(
        "/api/auth/wx-login", json={"code": ""}
    ).status_code == 422
