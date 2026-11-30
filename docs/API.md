# REST API 契约 v0.1.0

三端（小程序 / B 端管理端 / 后端）共同遵守本文档。**字段名、类型、路径大小写必须与本文一致。**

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
  "gender": "female",
  "height_cm": 165.0,
  "target_weight_kg": 55.0,
  "role": "user",
  "created_at": "2026-11-30T09:00:00"
}
```

`gender` 枚举：`unknown` | `male` | `female`；`role` 枚举：`user` | `admin`；可空字段返回 `null`。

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

---

## 1. 系统

### GET `/health`

无需认证。

```json
{ "status": "ok", "app": "health-weight", "version": "0.1.0" }
```

## 2. 认证

### POST `/auth/wx-login`

小程序登录。开发模式（未配置 `WECHAT_APPID`）下 `code` 直接映射为模拟 openid。

请求：

```json
{ "code": "0a1b2c3d", "nickname": "小美", "avatar_url": "" }
```

`nickname` / `avatar_url` 可选，仅首次创建用户时写入。

响应 `200`：

```json
{ "access_token": "eyJ...", "token_type": "bearer", "user": { /* UserOut */ } }
```

### POST `/auth/admin-login`

管理端账号密码登录。

请求：`{ "username": "admin", "password": "admin123" }`
响应 `200`：同上结构，`user.role` 为 `admin`。凭证错误返回 `401`。

### GET `/auth/me`

返回当前登录用户 `UserOut`。

## 3. 用户

### PUT `/users/me`

更新个人资料。请求体字段全部可选，只更新传入的字段。

```json
{ "nickname": "小美", "gender": "female", "height_cm": 165.0, "target_weight_kg": 55.0, "avatar_url": "" }
```

响应 `200`：`UserOut`。

### GET `/users`  🔒 admin

`skip` / `limit` / `keyword`（按昵称或 openid 模糊搜索，可选）。
响应：`{ "items": [UserOut], "total": 12 }`。

## 4. 体重记录

### GET `/weights`

`limit`（默认 30，最大 100）。返回当前用户记录，按 `recorded_date` 倒序。
响应：`{ "items": [WeightOut], "total": 8 }`。

### POST `/weights`

```json
{ "weight_kg": 62.5, "recorded_date": "2026-11-30", "note": "晨起空腹" }
```

`recorded_date` 省略时取服务端当天；`note` 可省略。同一用户同一天重复提交为**覆盖更新**（幂等），不产生重复记录。
响应 `201`：`WeightOut`。

### DELETE `/weights/{id}`  → `204`

只能删除自己的记录。

### GET `/weights/trend`

`days`（默认 30）。返回按日期升序的序列与变化量。

```json
{
  "items": [ { "date": "2026-11-28", "weight_kg": 63.2 }, { "date": "2026-11-30", "weight_kg": 62.5 } ],
  "start_kg": 63.2, "latest_kg": 62.5, "change_kg": -0.7, "target_kg": 55.0
}
```

无记录时 `items` 为 `[]`，数值字段为 `null`。

## 5. 打卡

### GET `/checkins`

`limit`（默认 30，最大 100）。返回当前用户打卡列表（按日期倒序），并附带连续打卡天数与今日是否已打卡。

```json
{
  "items": [ { /* CheckInOut */ } ],
  "total": 5,
  "streak": 3,
  "today_checked": true
}
```

`streak` 为从今天（若今天未打卡则从昨天）向前连续的天数。

### POST `/checkins`

```json
{
  "checkin_date": "2026-11-30", "weight_kg": 62.5, "mood": "good",
  "diet_note": "按食谱吃了三餐", "exercise_note": "快走 30 分钟"
}
```

除 `checkin_date`（默认今天）外均可省略。同一用户同一天重复提交为**覆盖更新**（幂等）。
响应 `201`：`CheckInOut`。

### DELETE `/checkins/{id}` → `204`

### GET `/admin/checkins`  🔒 admin

`skip` / `limit` / `user_id`（可选）。返回全部用户打卡记录，附带 `nickname` 字段。

```json
{ "items": [ { /* CheckInOut */ , "nickname": "小美" } ], "total": 40 }
```

## 6. 食谱

### GET `/recipes`

`category`（枚举，可选）、`keyword`（标题模糊搜索，可选）、`published_only`（默认 `true`；管理端传 `false` 查看全部）、`skip` / `limit`。
响应：`{ "items": [RecipeOut], "total": 12 }`，按 `sort_order` 升序再按 `id` 升序。

### GET `/recipes/{id}` → `RecipeOut`（`404` 若不存在）

### POST `/recipes`  🔒 admin → `201` `RecipeOut`

```json
{
  "title": "鸡胸肉藜麦沙拉", "category": "lunch", "calories": 420,
  "protein_g": 35.0, "carbs_g": 40.0, "fat_g": 12.0,
  "ingredients": "鸡胸肉 120g\n藜麦 50g", "steps": "1. ...", "tips": "...",
  "emoji": "🥗", "tags": "高蛋白,低脂", "is_published": true, "sort_order": 10
}
```

必填：`title`、`category`。其余可省略（数值默认 0，布尔默认 `true`，文本默认空串，`sort_order` 默认 0）。

### PUT `/recipes/{id}`  🔒 admin → `200` `RecipeOut`

请求体字段全部可选，只更新传入字段。

### DELETE `/recipes/{id}`  🔒 admin → `204`

## 7. 运动建议

### GET `/exercises`

`category`、`intensity`、`keyword`、`published_only`、`skip`、`limit`。
响应：`{ "items": [ExerciseOut], "total": 8 }`。

### GET `/exercises/{id}` → `ExerciseOut`

### POST `/exercises`  🔒 admin → `201` `ExerciseOut`

```json
{
  "title": "快走", "category": "cardio", "intensity": "low",
  "duration_min": 30, "calories_burned": 150,
  "description": "低冲击有氧", "key_points": "每分钟 100-120 步",
  "emoji": "🚶", "is_published": true
}
```

必填：`title`、`category`。

### PUT `/exercises/{id}`  🔒 admin → `200` `ExerciseOut`

### DELETE `/exercises/{id}`  🔒 admin → `204`

## 8. 首页聚合

### GET `/plans/today`

小程序首页一次性拉取所需数据，避免多次请求。

```json
{
  "date": "2026-11-30",
  "user": { /* UserOut */ },
  "latest_weight_kg": 62.5,
  "target_weight_kg": 55.0,
  "today_checked": true,
  "streak": 3,
  "recipes": {
    "breakfast": { /* RecipeOut */ },
    "lunch": { /* RecipeOut */ },
    "dinner": { /* RecipeOut */ },
    "snack": null
  },
  "exercises": [ { /* ExerciseOut */ }, { /* ExerciseOut */ } ]
}
```

`recipes` 每个餐次取该分类下 `sort_order` 最小的已发布食谱；无数据时为 `null`。`exercises` 最多 3 条已发布建议。

## 9. 统计

### GET `/stats/overview`  🔒 admin

```json
{
  "user_count": 12,
  "checkin_count": 40,
  "today_checkin_count": 5,
  "weight_record_count": 88,
  "recipe_count": 12,
  "exercise_count": 8,
  "avg_weight_kg": 63.4,
  "recent_checkins": [ { /* CheckInOut */ , "nickname": "小美" } ]
}
```

`recent_checkins` 为最近 5 条打卡（含用户昵称）。

---

## 枚举速查

| 字段 | 取值 |
| --- | --- |
| `gender` | `unknown` / `male` / `female` |
| `role` | `user` / `admin` |
| `mood` | `great` / `good` / `normal` / `bad` |
| `recipe.category` | `breakfast` / `lunch` / `dinner` / `snack` |
| `exercise.category` | `cardio` / `strength` / `stretch` |
| `exercise.intensity` | `low` / `medium` / `high` |

## 中文枚举显示名（前端可复用）

```text
breakfast=早餐, lunch=午餐, dinner=晚餐, snack=加餐
cardio=有氧, strength=力量, stretch=拉伸
low=低强度, medium=中强度, high=高强度
great=很棒, good=不错, normal=一般, bad=低落
```
