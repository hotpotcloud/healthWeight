# REST API 契约 v0.2.0

三端（小程序 / B 端管理端 / 后端）共同遵守本文档。**字段名、类型、路径大小写必须与本文一致。**

> v0.2.0 相对 v0.1.0：新增目标管理、饮食记录、运动记录、成就徽章、食谱收藏、数据周报；`UserOut` / `PlanTodayOut` / `StatsOverviewOut` 增加字段（向后兼容，旧字段全部保留）。

- Base URL：`http://127.0.0.1:8000/api`（小程序端可配置，见 `miniprogram/utils/config.js`；使用 `127.0.0.1` 避免 `localhost` 解析到 IPv6 `::1` 时命中其它占用 8000 端口的进程）
- 数据格式：`application/json; charset=utf-8`
- 认证：除 `/health`、`/auth/wx-login`、`/auth/admin-login` 外，全部请求需带 `Authorization: Bearer <access_token>`
- 错误：FastAPI 标准 `{ "detail": "错误描述" }`，HTTP 状态码 `400 / 401 / 403 / 404 / 409 / 422`
- 日期：ISO 格式字符串，`YYYY-MM-DD`（date）、`YYYY-MM-DDTHH:MM:SS`（datetime）
- 分页：查询参数 `skip`（默认 0）、`limit`（默认 20，最大 100），列表统一返回 `{ items: [...], total: number }`
- 权限：`admin` 标记的接口仅 `role=admin` 可访问，否则返回 403

---

## 通用对象

### UserOut

```json
{
  "id": 1,
  "openid": "mock_oX1a2b3c",
  "username": null,
  "nickname": "小美",
  "avatar_url": "",
  "avatar_emoji": "🌿",
  "gender": "female",
  "height_cm": 165.0,
  "start_weight_kg": 68.0,
  "target_weight_kg": 55.0,
  "target_date": "2027-02-28",
  "daily_calorie_goal": 1500,
  "role": "user",
  "created_at": "2026-11-30T09:00:00"
}
```

`gender` 枚举：`unknown` | `male` | `female`；`role` 枚举：`user` | `admin`；可空字段返回 `null`。v0.2.0 新增 `avatar_emoji`、`start_weight_kg`、`target_date`、`daily_calorie_goal`。

### WeightOut

```json
{ "id": 1, "user_id": 1, "weight_kg": 62.5, "recorded_date": "2026-11-30", "note": "晨起空腹", "created_at": "2026-11-30T09:00:00" }
```

### CheckInOut

```json
{
  "id": 1, "user_id": 1, "checkin_date": "2026-11-30",
  "weight_kg": 62.5, "mood": "good",
  "diet_note": "按食谱吃了早餐", "exercise_note": "快走 30 分钟",
  "created_at": "2026-11-30T09:00:00"
}
```

`mood` 枚举：`great` | `good` | `normal` | `bad`。

### RecipeOut

```json
{
  "id": 1, "title": "鸡胸肉藜麦沙拉", "category": "lunch",
  "calories": 420, "protein_g": 35.0, "carbs_g": 40.0, "fat_g": 12.0,
  "ingredients": "鸡胸肉 120g\n藜麦 50g\n生菜 适量", "steps": "1. 鸡胸肉煎熟\n2. 拌入藜麦与生菜",
  "tips": "少油少盐，可用橄榄油替代沙拉酱", "emoji": "🥗", "tags": "高蛋白,低脂",
  "is_published": true, "sort_order": 10, "created_at": "2026-11-30T09:00:00"
}
```

`category` 枚举：`breakfast` | `lunch` | `dinner` | `snack`。`ingredients` / `steps` 为多行文本（`\n` 换行）。

### ExerciseOut

```json
{
  "id": 1, "title": "快走", "category": "cardio", "intensity": "low",
  "duration_min": 30, "calories_burned": 150,
  "description": "低冲击有氧，适合减重初期", "key_points": "保持每分钟 100-120 步\n微微出汗即可",
  "emoji": "🚶", "is_published": true, "created_at": "2026-11-30T09:00:00"
}
```

`category` 枚举：`cardio` | `strength` | `stretch`；`intensity` 枚举：`low` | `medium` | `high`。

### DietRecordOut

```json
{
  "id": 1, "user_id": 1, "meal_type": "breakfast", "food_name": "燕麦牛奶碗",
  "calories": 350, "recorded_date": "2026-11-30", "note": "",
  "created_at": "2026-11-30T09:00:00"
}
```

`meal_type` 枚举与 `recipe.category` 相同：`breakfast` | `lunch` | `dinner` | `snack`。

### ExerciseRecordOut

```json
{
  "id": 1, "user_id": 1, "exercise_name": "快走", "duration_min": 30,
  "calories_burned": 150, "recorded_date": "2026-11-30", "note": "",
  "created_at": "2026-11-30T09:00:00"
}
```

### AchievementOut

```json
{
  "id": 1, "code": "first_weight", "title": "启程", "description": "记录第一次体重",
  "emoji": "🌱", "condition_type": "weight_count", "threshold": 1,
  "unlocked": true, "earned_at": "2026-11-25T09:00:00"
}
```

未解锁时 `unlocked=false`、`earned_at=null`。`condition_type` 枚举：`weight_count` | `checkin_count` | `streak` | `lost_weight` | `diet_count` | `exercise_count`。

### GoalProgressOut

```json
{
  "percent": 42,
  "lost_kg": 5.5,
  "remaining_kg": 7.5,
  "days_left": 90,
  "estimated_date": "2027-03-15"
}
```

数据不足时 `percent=0`，其余数值字段为 `null`，`estimated_date` 为 `null`。`percent` 为 0–100 整数（已减重 / 需减重，向下取整并截断到 100）。

---

## 1. 系统

### GET `/health`

无需认证。

```json
{ "status": "ok", "app": "health-weight", "version": "0.2.0" }
```

## 2. 认证

### POST `/auth/wx-login`

小程序登录。开发模式（未配置 `WECHAT_APPID`）下 `code` 直接映射为模拟 openid。

请求：

```json
{ "code": "0a1b2c3d", "nickname": "小美", "avatar_url": "" }
```

`nickname` / `avatar_url` 可选，仅首次创建用户时写入。响应 `200`：

```json
{ "access_token": "eyJ...", "token_type": "bearer", "user": { /* UserOut */ } }
```

### POST `/auth/admin-login`

请求：`{ "username": "admin", "password": "admin123" }`；响应 `200` 同上，`user.role` 为 `admin`。凭证错误返回 `401`。

### GET `/auth/me`

返回当前登录用户 `UserOut`。

## 3. 用户

### PUT `/users/me`

更新个人资料，字段全部可选，只更新传入的字段。

```json
{ "nickname": "小美", "avatar_emoji": "🌿", "gender": "female", "height_cm": 165.0, "target_weight_kg": 55.0, "avatar_url": "" }
```

响应 `200`：`UserOut`。

### GET `/users`  🔒 admin

`skip` / `limit` / `keyword`。响应：`{ "items": [UserOut], "total": 12 }`。

## 4. 体重记录

### GET `/weights`

`limit`（默认 30，最大 100），按 `recorded_date` 倒序。响应：`{ "items": [WeightOut], "total": 8 }`。

### POST `/weights`

```json
{ "weight_kg": 62.5, "recorded_date": "2026-11-30", "note": "晨起空腹" }
```

`recorded_date` 省略取当天；同用户同天重复提交为**覆盖更新**（幂等）。响应 `201`：`WeightOut`。首次记录会触发成就检查。

### DELETE `/weights/{id}` → `204`

### GET `/weights/trend`

`days`（默认 30）。按日期升序：

```json
{
  "items": [ { "date": "2026-11-28", "weight_kg": 63.2 } ],
  "start_kg": 63.2, "latest_kg": 62.5, "change_kg": -0.7, "target_kg": 55.0
}
```

无记录时 `items=[]`，数值字段为 `null`。

## 5. 打卡

### GET `/checkins`

`limit`（默认 30，最大 100）。响应：

```json
{ "items": [ { /* CheckInOut */ } ], "total": 5, "streak": 3, "today_checked": true }
```

### POST `/checkins`

```json
{ "checkin_date": "2026-11-30", "weight_kg": 62.5, "mood": "good", "diet_note": "按食谱吃了三餐", "exercise_note": "快走 30 分钟" }
```

除 `checkin_date`（默认今天）外均可省略；同用户同天重复提交为**覆盖更新**（幂等）。响应 `201`：`CheckInOut`。打卡后触发连续天数与减重成就检查。

### DELETE `/checkins/{id}` → `204`

### GET `/admin/checkins`  🔒 admin

`skip` / `limit` / `user_id`。响应：`{ "items": [ { /* CheckInOut */ , "nickname": "小美" } ], "total": 40 }`。

## 6. 食谱

### GET `/recipes`

`category` / `keyword` / `published_only`（默认 `true`）/ `skip` / `limit`。响应 `{ "items": [RecipeOut], "total": 12 }`，按 `sort_order` 再按 `id` 升序。

### GET `/recipes/{id}` → `RecipeOut`

### POST `/recipes`  🔒 admin → `201` `RecipeOut`

必填 `title`、`category`；其余可省略。

### PUT `/recipes/{id}`  🔒 admin → `200` `RecipeOut`

### DELETE `/recipes/{id}`  🔒 admin → `204`

## 7. 运动建议

### GET `/exercises`

`category` / `intensity` / `keyword` / `published_only` / `skip` / `limit`。响应 `{ "items": [ExerciseOut], "total": 8 }`。

### GET `/exercises/{id}` → `ExerciseOut`

### POST `/exercises`  🔒 admin → `201` `ExerciseOut`

必填 `title`、`category`。

### PUT `/exercises/{id}`  🔒 admin → `200` `ExerciseOut`

### DELETE `/exercises/{id}`  🔒 admin → `204`

## 8. 首页聚合

### GET `/plans/today`

小程序首页一次性拉取所需数据。v0.2.0 新增 `goal_progress`、`today_intake`、`today_burn`、`daily_calorie_goal`、`daily_tip`、`unlocked_achievement_count`、`favorite_count`。

```json
{
  "date": "2026-11-30",
  "user": { /* UserOut */ },
  "latest_weight_kg": 62.5,
  "target_weight_kg": 55.0,
  "today_checked": true,
  "streak": 3,
  "recipes": { "breakfast": { /* RecipeOut */ }, "lunch": null, "dinner": null, "snack": null },
  "exercises": [ { /* ExerciseOut */ } ],
  "goal_progress": { "percent": 42, "lost_kg": 5.5, "remaining_kg": 7.5, "days_left": 90, "estimated_date": "2027-03-15" },
  "today_intake": 980,
  "today_burn": 150,
  "daily_calorie_goal": 1500,
  "daily_tip": "慢慢来，比较快。今天也要好好吃饭 🌿",
  "unlocked_achievement_count": 3,
  "favorite_count": 2
}
```

`recipes` 每个餐次取该分类下 `sort_order` 最小的已发布食谱，无数据为 `null`；`exercises` 最多 3 条。`daily_tip` 按日期从固定文案池轮换，保证同一天所有用户看到同一句。

## 9. 统计

### GET `/stats/overview`  🔒 admin

```json
{
  "user_count": 12, "checkin_count": 40, "today_checkin_count": 5,
  "weight_record_count": 88, "recipe_count": 12, "exercise_count": 8,
  "avg_weight_kg": 63.4,
  "recent_checkins": [ { /* CheckInOut */ , "nickname": "小美" } ],
  "diet_record_count": 25,
  "exercise_record_count": 12,
  "unlocked_achievement_count": 9,
  "favorite_count": 6
}
```

后 4 个为 v0.2.0 新增。`recent_checkins` 为最近 5 条打卡。

## 10. 目标管理

### GET `/users/goal`

返回当前用户的目标设置与实时进度。

```json
{
  "start_weight_kg": 68.0,
  "target_weight_kg": 55.0,
  "target_date": "2027-02-28",
  "daily_calorie_goal": 1500,
  "height_cm": 165.0,
  "latest_weight_kg": 62.5,
  "progress": { "percent": 42, "lost_kg": 5.5, "remaining_kg": 7.5, "days_left": 90, "estimated_date": "2027-03-15" }
}
```

### PUT `/users/goal`

设置目标，字段全部可选，只更新传入字段。

```json
{ "start_weight_kg": 68.0, "target_weight_kg": 55.0, "target_date": "2027-02-28", "daily_calorie_goal": 1500 }
```

约束：`start_weight_kg`、`target_weight_kg` 在 20–400 之间；`daily_calorie_goal` 在 800–5000 之间；`target_date` 必须晚于今天。响应 `200`：同 `GET /users/goal` 结构。

## 11. 饮食记录

### GET `/diet-records`

`date`（默认今天，`YYYY-MM-DD`）/ `limit`（默认 50）。返回当天记录与汇总：

```json
{
  "items": [ { /* DietRecordOut */ } ],
  "total": 3,
  "total_calories": 980,
  "goal_calories": 1500,
  "by_meal": { "breakfast": 350, "lunch": 420, "dinner": 210, "snack": 0 }
}
```

`goal_calories` 取用户 `daily_calorie_goal`。`by_meal` 四个键恒存在，无记录为 0。

### POST `/diet-records`

```json
{ "meal_type": "lunch", "food_name": "鸡胸肉藜麦沙拉", "calories": 420, "recorded_date": "2026-11-30", "note": "" }
```

必填 `meal_type`、`food_name`、`calories`（0–5000）；`recorded_date` 默认今天。响应 `201`：`DietRecordOut`。首次记录触发成就检查。

### DELETE `/diet-records/{id}` → `204`

只能删除自己的记录。

## 12. 运动记录

### GET `/exercise-records`

`date`（默认今天）/ `limit`（默认 50）。响应：

```json
{ "items": [ { /* ExerciseRecordOut */ } ], "total": 1, "total_minutes": 30, "total_burned": 150 }
```

### POST `/exercise-records`

```json
{ "exercise_name": "快走", "duration_min": 30, "calories_burned": 150, "recorded_date": "2026-11-30", "note": "" }
```

必填 `exercise_name`、`duration_min`（1–1440）、`calories_burned`（0–5000）；`recorded_date` 默认今天。响应 `201`：`ExerciseRecordOut`。首次记录触发成就检查。

### DELETE `/exercise-records/{id}` → `204`

## 13. 成就徽章

### GET `/achievements`

返回全部成就定义及当前用户的解锁状态，按 `sort_order` 升序。

```json
{
  "items": [ { /* AchievementOut */ } ],
  "total": 10,
  "unlocked_count": 3
}
```

内置成就（10 个）：`first_weight`（启程）、`first_checkin`（第一步）、`first_diet`（好好吃饭）、`first_exercise`（动起来）、`streak_3`（坚持三天）、`streak_7`（一周不断）、`streak_14`（两周达人）、`streak_30`（月度冠军）、`lost_1kg`（轻了一公斤）、`lost_5kg`（蜕变五公斤）。

## 14. 食谱收藏

### GET `/favorites`

响应 `{ "items": [RecipeOut], "total": 2 }`，按收藏时间倒序。只返回仍存在且已发布的食谱。

### GET `/favorites/ids`

轻量接口，供列表页判断收藏态。响应 `{ "items": [1, 3, 5] }`（recipe_id 数组）。

### POST `/favorites`

请求 `{ "recipe_id": 1 }` → `201` `{ "recipe_id": 1, "created_at": "..." }`。重复收藏幂等，不产生重复记录；食谱不存在返回 `404`。

### DELETE `/favorites/{recipe_id}` → `204`

## 15. 数据周报

### GET `/reports/weekly`

`week_end`（可选，默认今天，`YYYY-MM-DD`）。返回以 `week_end` 为结束日的近 7 天（含）汇总。

```json
{
  "week_start": "2026-11-24",
  "week_end": "2026-11-30",
  "weight_start_kg": 63.5,
  "weight_end_kg": 62.5,
  "weight_change_kg": -1.0,
  "checkin_days": 6,
  "total_intake": 9800,
  "total_burn": 1200,
  "avg_daily_calories": 1400,
  "diet_record_count": 21,
  "exercise_record_count": 7,
  "daily": [
    { "date": "2026-11-24", "weight_kg": 63.5, "checked": true, "intake": 1450, "burn": 200 }
  ]
}
```

`daily` 恒为 7 条（日期升序），无数据的日期对应字段为 `null` / 0 / `false`。`avg_daily_calories` 只按有饮食记录的日期平均，无记录为 0。

---

## 枚举速查

| 字段 | 取值 |
| --- | --- |
| `gender` | `unknown` / `male` / `female` |
| `role` | `user` / `admin` |
| `mood` | `great` / `good` / `normal` / `bad` |
| `recipe.category` / `diet.meal_type` | `breakfast` / `lunch` / `dinner` / `snack` |
| `exercise.category` | `cardio` / `strength` / `stretch` |
| `exercise.intensity` | `low` / `medium` / `high` |
| `achievement.condition_type` | `weight_count` / `checkin_count` / `streak` / `lost_weight` / `diet_count` / `exercise_count` |

## 中文枚举显示名（前端可复用）

```text
breakfast=早餐, lunch=午餐, dinner=晚餐, snack=加餐
cardio=有氧, strength=力量, stretch=拉伸
low=低强度, medium=中强度, high=高强度
great=很棒, good=不错, normal=一般, bad=低落
first_weight=启程, first_checkin=第一步, first_diet=好好吃饭, first_exercise=动起来
streak_3=坚持三天, streak_7=一周不断, streak_14=两周达人, streak_30=月度冠军
lost_1kg=轻了一公斤, lost_5kg=蜕变五公斤
```
