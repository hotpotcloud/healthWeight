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
    assert resp.json() == {"status": "ok", "app": "health-weight", "version": "0.2.0"}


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


# ---- v0.2.0 新增接口回归 ----

def test_user_out_v02_fields(client, user_token):
    body = client.get("/api/auth/me", headers=auth(user_token)).json()
    for key in ("avatar_emoji", "start_weight_kg", "target_date", "daily_calorie_goal"):
        assert key in body
    assert body["avatar_emoji"] == "🌿"


def test_goal_get_put_and_progress(client, user_token):
    empty = client.get("/api/users/goal", headers=auth(user_token))
    assert empty.status_code == 200
    body = empty.json()
    for key in (
        "start_weight_kg", "target_weight_kg", "target_date",
        "daily_calorie_goal", "height_cm", "latest_weight_kg", "progress",
    ):
        assert key in body
    assert set(body["progress"]) == {
        "percent", "lost_kg", "remaining_kg", "days_left", "estimated_date",
    }
    assert body["progress"]["percent"] == 0
    assert body["progress"]["estimated_date"] is None

    # 约束校验：数值范围与目标日期必须晚于今天
    assert client.put(
        "/api/users/goal", headers=auth(user_token), json={"start_weight_kg": 10}
    ).status_code == 422
    assert client.put(
        "/api/users/goal", headers=auth(user_token), json={"daily_calorie_goal": 100}
    ).status_code == 422
    assert client.put(
        "/api/users/goal", headers=auth(user_token),
        json={"target_date": date.today().isoformat()},
    ).status_code == 422

    target_day = (date.today() + timedelta(days=90)).isoformat()
    updated = client.put(
        "/api/users/goal", headers=auth(user_token),
        json={
            "start_weight_kg": 70.0,
            "target_weight_kg": 60.0,
            "target_date": target_day,
            "daily_calorie_goal": 1500,
        },
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["daily_calorie_goal"] == 1500
    assert updated.json()["target_date"] == target_day

    # 写入一条体重使进度有真实数据：已减 5kg / 需减 10kg = 50%
    assert client.post(
        "/api/weights", headers=auth(user_token),
        json={"weight_kg": 65.0, "recorded_date": date.today().isoformat()},
    ).status_code == 201
    progress = client.get("/api/users/goal", headers=auth(user_token)).json()["progress"]
    assert progress["percent"] == 50
    assert progress["lost_kg"] == 5.0
    assert progress["remaining_kg"] == 5.0
    assert progress["days_left"] == 90
    assert progress["estimated_date"] is not None


def test_diet_records_crud_and_summary(client, user_token):
    day = date.today().isoformat()
    for meal, name, calories in (
        ("breakfast", "燕麦牛奶碗", 350),
        ("lunch", "鸡胸肉藜麦沙拉", 420),
        ("dinner", "番茄豆腐虾仁汤", 210),
    ):
        resp = client.post(
            "/api/diet-records", headers=auth(user_token),
            json={
                "meal_type": meal, "food_name": name, "calories": calories,
                "recorded_date": day, "note": "",
            },
        )
        assert resp.status_code == 201, resp.text
        assert resp.json()["meal_type"] == meal

    body = client.get("/api/diet-records", headers=auth(user_token)).json()
    assert body["total"] == 3
    assert body["total_calories"] == 980
    assert body["goal_calories"] == 1500
    assert set(body["by_meal"]) == {"breakfast", "lunch", "dinner", "snack"}
    assert body["by_meal"] == {
        "breakfast": 350, "lunch": 420, "dinner": 210, "snack": 0,
    }

    other = client.get(
        "/api/diet-records?date=2020-01-01", headers=auth(user_token)
    ).json()
    assert other["total"] == 0
    assert other["total_calories"] == 0
    assert other["by_meal"] == {
        "breakfast": 0, "lunch": 0, "dinner": 0, "snack": 0,
    }

    assert client.post(
        "/api/diet-records", headers=auth(user_token),
        json={"meal_type": "lunch", "food_name": "x", "calories": -1},
    ).status_code == 422
    assert client.post(
        "/api/diet-records", headers=auth(user_token),
        json={"meal_type": "brunch", "food_name": "x", "calories": 100},
    ).status_code == 422

    record_id = body["items"][-1]["id"]
    assert client.delete(
        f"/api/diet-records/{record_id}", headers=auth(user_token)
    ).status_code == 204
    assert client.get(
        "/api/diet-records", headers=auth(user_token)
    ).json()["total"] == 2


def test_exercise_records_crud_and_summary(client, user_token):
    day = date.today().isoformat()
    for name, minutes, burned in (("快走", 30, 150), ("徒手深蹲", 15, 120)):
        resp = client.post(
            "/api/exercise-records", headers=auth(user_token),
            json={
                "exercise_name": name, "duration_min": minutes,
                "calories_burned": burned, "recorded_date": day,
            },
        )
        assert resp.status_code == 201, resp.text

    body = client.get("/api/exercise-records", headers=auth(user_token)).json()
    assert body["total"] == 2
    assert body["total_minutes"] == 45
    assert body["total_burned"] == 270

    assert client.post(
        "/api/exercise-records", headers=auth(user_token),
        json={"exercise_name": "x", "duration_min": 0, "calories_burned": 10},
    ).status_code == 422

    record_id = body["items"][-1]["id"]
    assert client.delete(
        f"/api/exercise-records/{record_id}", headers=auth(user_token)
    ).status_code == 204
    assert client.get(
        "/api/exercise-records", headers=auth(user_token)
    ).json()["total"] == 1


def test_achievements_list_and_auto_unlock(client, user_token):
    resp = client.get("/api/achievements", headers=auth(user_token))
    assert resp.status_code == 200
    body = resp.json()
    assert body["total"] == 10
    assert len(body["items"]) == 10
    assert body["unlocked_count"] >= 1
    assert {item["code"] for item in body["items"]} == {
        "first_weight", "first_checkin", "first_diet", "first_exercise",
        "streak_3", "streak_7", "streak_14", "streak_30",
        "lost_1kg", "lost_5kg",
    }
    for item in body["items"]:
        for key in (
            "id", "code", "title", "description", "emoji",
            "condition_type", "threshold", "unlocked", "earned_at",
        ):
            assert key in item
    by_code = {item["code"]: item for item in body["items"]}
    # 首次体重 / 打卡 / 饮食 / 运动记录与连续 3 天打卡均已自动解锁
    for code in (
        "first_weight", "first_checkin", "first_diet", "first_exercise", "streak_3",
    ):
        assert by_code[code]["unlocked"] is True, code
        assert by_code[code]["earned_at"] is not None
    assert body["unlocked_count"] == sum(1 for i in body["items"] if i["unlocked"])


def test_favorites_crud_and_idempotency(client, user_token):
    recipes = client.get("/api/recipes", headers=auth(user_token)).json()["items"]
    assert len(recipes) >= 2
    first_id, second_id = recipes[0]["id"], recipes[1]["id"]

    created = client.post(
        "/api/favorites", headers=auth(user_token), json={"recipe_id": first_id}
    )
    assert created.status_code == 201, created.text
    assert created.json()["recipe_id"] == first_id
    assert created.json()["created_at"]

    # 重复收藏幂等：不新增记录，created_at 不变
    repeated = client.post(
        "/api/favorites", headers=auth(user_token), json={"recipe_id": first_id}
    )
    assert repeated.status_code == 201
    assert repeated.json()["created_at"] == created.json()["created_at"]

    assert client.post(
        "/api/favorites", headers=auth(user_token), json={"recipe_id": 999999}
    ).status_code == 404

    listed = client.get("/api/favorites", headers=auth(user_token)).json()
    assert listed["total"] == 1
    assert listed["items"][0]["id"] == first_id
    assert client.get(
        "/api/favorites/ids", headers=auth(user_token)
    ).json()["items"] == [first_id]

    assert client.post(
        "/api/favorites", headers=auth(user_token), json={"recipe_id": second_id}
    ).status_code == 201
    assert set(
        client.get("/api/favorites/ids", headers=auth(user_token)).json()["items"]
    ) == {first_id, second_id}

    assert client.delete(
        f"/api/favorites/{first_id}", headers=auth(user_token)
    ).status_code == 204
    assert client.delete(
        f"/api/favorites/{first_id}", headers=auth(user_token)
    ).status_code == 204
    assert client.get(
        "/api/favorites/ids", headers=auth(user_token)
    ).json()["items"] == [second_id]
    assert client.delete(
        f"/api/favorites/{second_id}", headers=auth(user_token)
    ).status_code == 204


def test_weekly_report_structure(client, user_token):
    resp = client.get("/api/reports/weekly", headers=auth(user_token))
    assert resp.status_code == 200, resp.text
    body = resp.json()
    for key in (
        "week_start", "week_end", "weight_start_kg", "weight_end_kg",
        "weight_change_kg", "checkin_days", "total_intake", "total_burn",
        "avg_daily_calories", "diet_record_count", "exercise_record_count", "daily",
    ):
        assert key in body
    assert len(body["daily"]) == 7
    dates = [item["date"] for item in body["daily"]]
    assert dates == sorted(dates)
    assert (
        date.fromisoformat(body["week_end"])
        - date.fromisoformat(body["week_start"])
    ).days == 6
    for item in body["daily"]:
        assert set(item) == {"date", "weight_kg", "checked", "intake", "burn"}
    assert body["diet_record_count"] >= 1
    assert body["exercise_record_count"] >= 1

    custom_end = (date.today() - timedelta(days=7)).isoformat()
    custom = client.get(
        f"/api/reports/weekly?week_end={custom_end}", headers=auth(user_token)
    )
    assert custom.status_code == 200
    assert custom.json()["week_end"] == custom_end
    assert len(custom.json()["daily"]) == 7


def test_plan_today_v02_fields(client, user_token):
    body = client.get("/api/plans/today", headers=auth(user_token)).json()
    for key in (
        "goal_progress", "today_intake", "today_burn", "daily_calorie_goal",
        "daily_tip", "unlocked_achievement_count", "favorite_count",
    ):
        assert key in body
    assert set(body["goal_progress"]) == {
        "percent", "lost_kg", "remaining_kg", "days_left", "estimated_date",
    }
    assert isinstance(body["daily_tip"], str) and body["daily_tip"]
    assert isinstance(body["today_intake"], int)
    assert isinstance(body["today_burn"], int)
    assert body["daily_calorie_goal"] == 1500
    assert body["favorite_count"] == 0


def test_stats_overview_v02_fields(client, admin_token):
    body = client.get("/api/stats/overview", headers=auth(admin_token)).json()
    for key in (
        "diet_record_count", "exercise_record_count",
        "unlocked_achievement_count", "favorite_count",
    ):
        assert key in body
        assert isinstance(body[key], int)


def test_new_endpoints_require_auth(client):
    cases = [
        ("get", "/api/users/goal", None),
        ("put", "/api/users/goal", {}),
        ("get", "/api/diet-records", None),
        ("post", "/api/diet-records", {
            "meal_type": "lunch", "food_name": "x", "calories": 100,
        }),
        ("delete", "/api/diet-records/1", None),
        ("get", "/api/exercise-records", None),
        ("post", "/api/exercise-records", {
            "exercise_name": "x", "duration_min": 10, "calories_burned": 50,
        }),
        ("delete", "/api/exercise-records/1", None),
        ("get", "/api/achievements", None),
        ("get", "/api/favorites", None),
        ("get", "/api/favorites/ids", None),
        ("post", "/api/favorites", {"recipe_id": 1}),
        ("delete", "/api/favorites/1", None),
        ("get", "/api/reports/weekly", None),
    ]
    for method, path, payload in cases:
        call = getattr(client, method)
        resp = call(path, json=payload) if payload is not None else call(path)
        assert resp.status_code == 401, f"{method.upper()} {path} -> {resp.status_code}"
