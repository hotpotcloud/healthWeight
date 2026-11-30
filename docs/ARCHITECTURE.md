# 架构设计说明

## 1. 总体结构

```text
┌─────────────────────────┐        ┌──────────────────────────┐
│  微信小程序（原生）       │        │  B 端管理端（React+TS）   │
│  miniprogram/            │        │  admin/                   │
│  首页/体重/打卡/食谱/     │        │  登录/概览/用户/食谱/      │
│  运动/我的               │        │  运动/打卡                │
└────────────┬────────────┘        └────────────┬─────────────┘
             │  HTTPS + Bearer Token             │ /api 代理（Vite dev）
             └──────────────┬───────────────────┘
                            ▼
                ┌───────────────────────────┐
                │  FastAPI  server/          │
                │  routers → schemas → ORM  │
                │  JWT 鉴权 / 角色鉴权       │
                └────────────┬──────────────┘
                             ▼
                ┌───────────────────────────┐
                │ SQLite（开发）             │
                │ PostgreSQL（生产可切换）   │
                └───────────────────────────┘
```

三端共享 [`docs/API.md`](API.md) 作为唯一接口契约。后端不渲染页面，不含任何前端资产。

## 2. 认证与身份

| 场景 | 流程 |
| --- | --- |
| 小程序用户 | `wx.login()` 获取 code → `POST /auth/wx-login` → 后端用 `WECHAT_APPID/SECRET` 调用微信 `jscode2session` 换 openid → 按 openid 查找或创建 `User(role=user)` → 签发 JWT |
| 开发模拟登录 | 未配置微信凭证时，后端以 `mock_<code>` 作为 openid，跳过网络调用。保证本机、CI、无微信账号环境下可完整联调 |
| 管理端 | `POST /auth/admin-login` 校验用户名密码（PBKDF2 哈希）→ 签发 JWT |
| 请求鉴权 | `Authorization: Bearer <token>` → `deps.get_current_user` 解析 JWT 得到 `user_id` → 查库得到 `User`；`deps.require_admin` 额外校验 `role=admin` |

JWT 载荷包含 `sub`（用户 ID 字符串）与 `exp`。开发默认有效期 7 天，生产环境应缩短并配合刷新机制。

> 安全边界：小程序用户只能读写自己的体重与打卡数据（后端按 `current_user.id` 过滤）；食谱、运动为全局只读内容，写操作仅管理员可执行。

## 3. 数据模型关系

```text
User (1) ──< (N) WeightRecord     用户 + 日期唯一
User (1) ──< (N) CheckIn          用户 + 日期唯一
Recipe                            全局内容，管理端维护
Exercise                          全局内容，管理端维护
```

- `WeightRecord` 与 `CheckIn` 中的 `weight_kg` 相互独立：前者是体重曲线的数据源，后者是打卡当天的快照，便于打卡时快速填写而不强制先录体重。
- 同一个 `(user_id, date)` 的重复提交采用**覆盖更新（幂等）**，避免小程序端重复点击产生脏数据。
- 连续打卡天数 `streak` 由后端按日期集合实时计算，不落库，避免状态不一致。

## 4. 后端分层

| 层 | 文件 | 职责 |
| --- | --- | --- |
| 入口 | `app/main.py` | 创建 FastAPI 实例、CORS、注册路由、健康检查 |
| 配置 | `app/config.py` | Pydantic Settings，读取 `.env` 与环境变量 |
| 持久化 | `app/database.py`、`app/models.py` | 引擎 / SessionLocal / Base，ORM 模型 |
| 契约 | `app/schemas.py` | 请求与响应 Pydantic 模型，`from_attributes=True` |
| 安全 | `app/security.py`、`app/deps.py` | 密码哈希、JWT 编解码、依赖注入与权限 |
| 路由 | `app/routers/*.py` | 按资源划分，薄层：校验 → 查询 → 返回 |
| 初始化 | `app/seed.py` | 建表、创建管理员、写入示例食谱/运动/用户数据 |

数据库会话通过 `Depends(get_db)` 按请求创建并关闭；所有写操作显式 `commit`。

## 5. 前端分层

- 小程序：`utils/request.js` 统一注入 token、处理 401 与错误提示；`utils/api.js` 集中声明接口；`utils/auth.js` 管理登录态与 `wx.login`。页面只处理 UI 与 `setData`，不做复杂表达式运算（WXML 限制）。
- 管理端：`src/api/client.ts` 封装 fetch + token + 错误处理；`src/api/index.ts` 声明接口；`src/types/index.ts` 与后端 schema 一一对应；页面用 Ant Design 组件与 React Router 组织。

## 6. 环境与部署

| 环境 | 数据库 | 微信登录 | 域名校验 |
| --- | --- | --- | --- |
| 本地开发 | SQLite 文件 | 模拟 openid | 开发者工具关闭 `urlCheck` |
| 生产 | PostgreSQL | 真实 `jscode2session` | 小程序后台配置 HTTPS 合法域名 |

后端无状态，可水平扩展；`server/Dockerfile` 提供容器化入口。切换 PostgreSQL 只需改 `DATABASE_URL` 并安装对应驱动。

## 7. 已知边界与后续扩展

1. 首版不含食谱/运动的个性化推荐算法，首页按分类取排序第一条；后续可基于用户身高、体重、目标做规则引擎或 LLM 推荐。
2. 不含图片上传，食谱与运动使用 `emoji` 字段做视觉占位；接入对象存储后可扩展 `cover_url`。
3. 不含消息订阅与推送提醒，打卡提醒需后续接入微信订阅消息。
4. 管理端首版为单管理员，未实现 RBAC 多角色；`role` 字段已预留 `admin` 判定。
5. 统计接口为实时聚合查询，数据量大后应改为定时预聚合表。
