# 架构设计说明（v0.2.0）

## 1. 总体结构

```text
┌─────────────────────────┐        ┌──────────────────────────┐
│  微信小程序（原生）       │        │  B 端管理端（React+TS）   │
│  miniprogram/            │        │  admin/                   │
│  12 页：5 tab + 7 二级页  │        │  登录/概览/用户/食谱/      │
│  首页/数据/打卡/食谱/我的 │        │  运动/打卡                │
└────────────┬────────────┘        └────────────┬─────────────┘
             │  HTTPS + Bearer Token             │ /api 代理（Vite dev）
             └──────────────┬───────────────────┘
                            ▼
                ┌───────────────────────────┐
                │  FastAPI  server/          │
                │  routers → schemas → ORM  │
                │  JWT 鉴权 / 角色鉴权       │
                │  聚合：首页 / 周报 / 统计   │
                └────────────┬──────────────┘
                             ▼
                ┌───────────────────────────┐
                │ SQLite（开发，10 张表）    │
                │ PostgreSQL（生产可切换）   │
                └───────────────────────────┘
```

三端共享 [`docs/API.md`](API.md) 作为唯一接口契约，小程序端共享 [`docs/DESIGN.md`](DESIGN.md) 作为唯一视觉规范。后端不渲染页面，不含任何前端资产。

## 2. 认证与身份

| 场景 | 流程 |
| --- | --- |
| 小程序用户 | `wx.login()` 获取 code → `POST /auth/wx-login` → 后端用 `WECHAT_APPID/SECRET` 调用微信 `jscode2session` 换 openid → 按 openid 查找或创建 `User(role=user)` → 签发 JWT |
| 开发模拟登录 | 未配置微信凭证时，后端以 `mock_<code>` 作为 openid，跳过网络调用。保证本机、CI、无微信账号环境下可完整联调 |
| 管理端 | `POST /auth/admin-login` 校验用户名密码（PBKDF2 哈希）→ 签发 JWT |
| 请求鉴权 | `Authorization: Bearer <token>` → `deps.get_current_user` 解析 JWT 得到 `user_id` → 查库得到 `User`；`deps.require_admin` 额外校验 `role=admin` |

JWT 载荷包含 `sub`（用户 ID 字符串）与 `exp`。开发默认有效期 7 天，生产环境应缩短并配合刷新机制。

> 安全边界：小程序用户只能读写**自己的**体重、打卡、饮食、运动、收藏与成就数据（后端按 `current_user.id` 过滤）；食谱、运动建议、成就定义为全局只读内容，写操作仅管理员可执行。

## 3. 数据模型关系（10 张表）

```text
User (1) ──< (N) WeightRecord        用户 + 日期唯一
User (1) ──< (N) CheckIn             用户 + 日期唯一
User (1) ──< (N) DietRecord          饮食流水，按日期/餐次汇总
User (1) ──< (N) ExerciseRecord      运动流水，按日期汇总
User (1) ──< (N) UserAchievement ──> (1) Achievement   徽章定义 + 解锁记录
User (1) ──< (N) FavoriteRecipe ──> (1) Recipe          用户 + 食谱唯一
Recipe / Exercise                    全局内容，管理端维护
```

- `WeightRecord` 与 `CheckIn` 中的 `weight_kg` 相互独立：前者是体重曲线的数据源，后者是打卡当天的快照。
- `DietRecord` / `ExerciseRecord` 是**流水**（同用户同日可多条），与体重/打卡的**按日唯一**语义不同；首页能量卡与周报按日期聚合。
- 同一个 `(user_id, date)` 的体重与打卡重复提交采用**覆盖更新（幂等）**；收藏采用唯一约束幂等。
- 连续打卡天数 `streak` 与目标进度 `percent` 由后端实时计算，不落库，避免状态不一致。
- 成就解锁在首次记录体重/打卡/饮食/运动后触发 `services.evaluate_achievements()`，用唯一约束保证幂等；不因成就判定失败影响主流程。

### 数据库迁移策略

`Base.metadata.create_all()` 不会为已存在的表补列。`init_db()` 使用 `sqlalchemy.inspect(engine)` 检查 `users` 表列，缺失列用 `ALTER TABLE ... ADD COLUMN` 幂等补齐；新增表由 `create_all` 自动创建。因此从 v0.1.0 升级**无需删库**，正在运行的演示数据得以保留。

## 4. 后端分层

| 层 | 文件 | 职责 |
| --- | --- | --- |
| 入口 | `app/main.py` | 创建 FastAPI 实例、CORS、注册全部路由、健康检查 |
| 配置 | `app/config.py` | Pydantic Settings，读取 `.env` 与环境变量 |
| 持久化 | `app/database.py`、`app/models.py` | 引擎 / SessionLocal / Base / 幂等列迁移，10 类 ORM 模型 |
| 契约 | `app/schemas.py` | 请求与响应 Pydantic 模型，`from_attributes=True` |
| 安全 | `app/security.py`、`app/deps.py` | 密码哈希、JWT 编解码、依赖注入与权限 |
| 业务计算 | `app/services.py` | 连续天数、最新体重、成就判定、每日鼓励语 |
| 路由 | `app/routers/*.py` | 按资源划分，薄层：校验 → 查询 → 返回 |
| 初始化 | `app/seed.py` | 建表、管理员、成就定义、示例食谱/运动/记录（幂等） |

数据库会话通过 `Depends(get_db)` 按请求创建并关闭；所有写操作显式 `commit`。

## 5. 前端分层

### 小程序（原生，零 npm）

- `utils/request.js`：Promise 化 `wx.request`，自动注入 token、统一错误 toast、401 清理登录态；422 时提取 FastAPI 数组 `detail` 的首条消息。
- `utils/api.js`：集中声明 40 个接口，路径与参数严格对齐契约。
- `utils/auth.js`：`wx.login` → `/auth/wx-login` 登录态管理，模块级 `loginPromise` 去重。
- `utils/format.js`：枚举中文映射与日期/数值格式化，使 WXML 只做简单取值。
- `app.wxss`：**全局设计系统**，统一提供 Hero 渐变卡、环形进度、图表、图标容器、胶囊标签、骨架屏、入场动效等类；页面私有类以页面前缀隔离（`idx-` / `wgt-` / `rpt-` / `chk-` / `ach-` / `prf-` / `goal-` / `rcp-` / `rdt-` / `ext-` / `diet-` / `exl-`）。
- `images/`：5 组 tabBar PNG 图标（由 `scripts/generate_icons.py` 生成，可重复生成）。

复杂计算（月历格子、百分比、样式字符串、canvas 坐标、多行文本拆分）全部在页面 JS 完成，WXML 不做函数调用与复杂表达式。跨页传参通过 `wx.setStorageSync` + `onShow` 读取（因 `switchTab` 不支持 query）。

### 管理端

`src/api/client.ts` 封装 fetch + token + 错误处理；`src/api/index.ts` 声明接口；`src/types/index.ts` 与后端 schema 一一对应；页面用 Ant Design 与 React Router 组织。

## 6. C 端设计体系

详见 [`docs/DESIGN.md`](DESIGN.md)。要点：

- 品牌主色 `#0E9F6E` + 深绿到薄荷的渐变 Hero，页面顶部柔和绿色渐变背景；暖橙 `#F97346` 表示摄入、蓝色 `#4EA8DE` 表示消耗、紫色 `#8B7CF6` 表示成就。
- 信息层次：巨型数字 → 区块标题 → 说明文字；卡片圆角 28rpx + 柔和阴影，按钮为渐变胶囊。
- 视觉组件：`conic-gradient` 环形进度、`canvas type="2d"` 体重折线、CSS 柱状图、emoji 渐变图标容器、骨架屏与 `fadeUp` 入场动效。
- 情感化：每日鼓励语、成就徽章墙、陪伴语气文案、插画式空态。
- 预览：`docs/design-preview.html` 在浏览器中静态还原 4 个关键界面，`docs/icon-preview.png` 展示图标。

## 7. 环境与部署

| 环境 | 数据库 | 微信登录 | 域名校验 |
| --- | --- | --- | --- |
| 本地开发 | SQLite 文件 | 模拟 openid | 开发者工具关闭 `urlCheck` |
| 生产 | PostgreSQL | 真实 `jscode2session` | 小程序后台配置 HTTPS 合法域名 |

后端无状态，可水平扩展；`server/Dockerfile` 提供容器化入口。切换 PostgreSQL 只需改 `DATABASE_URL` 并安装对应驱动。所有客户端使用 `127.0.0.1` 而非 `localhost`，避免 IPv6 解析命中其它占用 8000 端口的进程。

## 8. 已知边界与后续扩展

1. 食谱/运动推荐仍按分类取排序第一条，未做个性化算法；后续可基于身高、体重、目标做规则引擎或 LLM 推荐。
2. 不含图片上传，视觉用 `emoji` 字段 + CSS 渐变容器；接入对象存储后可扩展 `cover_url`。
3. 不含消息订阅与推送提醒，打卡提醒需后续接入微信订阅消息。
4. 管理端为单管理员，未实现 RBAC 多角色；`role` 字段已预留 `admin` 判定。
5. 统计与周报为实时聚合查询，数据量大后应改为定时预聚合表。
6. 管理端尚未提供饮食/运动流水与成就定义的可视化管理页面，首版这些数据由 C 端产生、通过概览统计间接观察。
7. 小程序未做真机编译与性能压测（本机未确认安装微信开发者工具），交付以静态规范校验与浏览器设计预览为准。
