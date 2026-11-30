# healthWeight · 轻减｜减重陪伴应用

面向减重用户的微信小程序 + 面向运营人员的 B 端管理端。不止于「记录」，而是把**目标、饮食、运动、打卡、成就、复盘**串成完整的陪伴闭环；C 端按消费级产品标准设计。

> 当前版本 **v0.2.0**：10 张表 / 40 个 REST 接口 / 12 个小程序页面 / 6 个管理端页面。

## 功能地图

| 模块 | C 端（小程序） | 后端能力 |
| --- | --- | --- |
| 目标 | 目标设定、进度环、预计达成日、剩余天数 | `/users/goal` 目标与实时进度计算 |
| 体重 | canvas 折线趋势、目标虚线、7/30/90 天切换、记录增删 | `/weights` 幂等写入、`/weights/trend` |
| 饮食 | 今日摄入环、四餐汇总、快捷食物、饮食记录 | `/diet-records` 记录与按餐次汇总 |
| 运动 | 运动建议、今日消耗、快捷填入、运动记录 | `/exercise-records` 记录与消耗汇总 |
| 打卡 | 月历视图、连续天数、心情选择、成就墙入口 | `/checkins` 幂等打卡、连续天数计算 |
| 成就 | 10 枚徽章墙、解锁条件、进度 | 自动判定解锁（首次记录 / 连续天数 / 减重里程碑） |
| 食谱 | 卡片流、分类筛选、详情营养构成、收藏 | `/recipes`、`/favorites` 幂等收藏 |
| 复盘 | 数据周报（7 日柱状、4 宫格指标、每日明细） | `/reports/weekly` |
| 陪伴 | 每日鼓励语、情感化空态、成就角标 | `/plans/today` 按日期轮换文案 |
| 运营 | — | 管理端登录 / 概览 / 用户 / 食谱 / 运动 / 打卡 CRUD |

## 技术栈

| 端 | 目录 | 技术选型 |
| --- | --- | --- |
| 后端服务 | `server/` | Python 3.11+ / FastAPI / SQLAlchemy 2.0 / Pydantic v2 / SQLite（可切 PostgreSQL） / JWT |
| 微信小程序 | `miniprogram/` | 原生微信小程序（基于 `workbuddy-native-basic@1.0.0`），零 npm 依赖 |
| B 端管理端 | `admin/` | React 18 / TypeScript / Vite / Ant Design 5 / React Router |

接口契约 [`docs/API.md`](docs/API.md) · 架构设计 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · **C 端设计规范 [`docs/DESIGN.md`](docs/DESIGN.md)** · 视觉预览 [`docs/design-preview.html`](docs/design-preview.html)（可直接在浏览器打开）。

## 目录结构

```text
healthWeight/
├── server/                 # FastAPI 后端
│   ├── app/
│   │   ├── main.py         # 应用入口、CORS、路由注册
│   │   ├── config.py       # 配置（环境变量）
│   │   ├── database.py     # 引擎 / Session / Base / 幂等列迁移
│   │   ├── models.py       # 10 类 ORM 模型
│   │   ├── schemas.py      # 请求 / 响应模型
│   │   ├── security.py     # JWT、密码哈希
│   │   ├── deps.py         # 依赖注入与权限校验
│   │   ├── services.py     # 连续天数、成就判定等可复用计算
│   │   ├── seed.py         # 种子数据（可重复执行）
│   │   └── routers/        # 分模块路由
│   ├── tests/              # pytest 接口测试
│   ├── requirements.txt / .env.example / Dockerfile
├── miniprogram/            # 原生微信小程序
│   ├── pages/              # 12 个页面（5 个 tab + 7 个二级页）
│   ├── images/             # 5 组 tabBar 图标（10 个 PNG）
│   ├── utils/              # 请求封装、接口定义、登录态、格式化
│   └── app.json / app.js / app.wxss
├── admin/                  # B 端管理端
│   └── src/                # api / types / layouts / pages
├── docs/                   # API 契约、架构、C 端设计规范、视觉预览、图标预览
├── scripts/                # 仓库自检、契约比对、图标生成
└── README.md
```

## 快速启动

### 1. 启动后端（端口 8000）

```bash
cd server
uv venv .venv
uv pip install -r requirements.txt        # 或: pip install -r requirements.txt
cp .env.example .env                      # 可选，按需修改
python -m app.seed                        # 建表 + 写入示例数据（可重复执行）
uvicorn app.main:app --reload --port 8000
```

- 接口文档（Swagger UI）：<http://127.0.0.1:8000/docs>
- 健康检查：<http://127.0.0.1:8000/api/health>

> 从 v0.1.0 升级时无需删库：`init_db()` 会检查 `users` 表并幂等补齐新增列，新增表由 `create_all` 自动创建。

### 2. 启动 B 端管理端（端口 5173）

```bash
cd admin
npm install
npm run dev
```

Vite 已配置 `/api` 代理到 `http://127.0.0.1:8000`，无需处理跨域。默认管理员账号 `admin` / `admin123`。

### 3. 运行微信小程序

用微信开发者工具「导入项目」选择 `miniprogram/` 目录，AppID 可使用测试号（`project.config.json` 中已设为 `touristappid`）。

1. 在 `miniprogram/utils/config.js` 中确认 `baseURL` 指向本机后端（默认 `http://127.0.0.1:8000/api`）。**用 `127.0.0.1` 而非 `localhost`**：部分环境 `localhost` 会解析到 IPv6 `::1` 并命中其它占用 8000 端口的进程。
2. 工程已将 `project.config.json` 的 `urlCheck` 设为 `false`，本地 HTTP 请求可直接联通。**正式发布前必须恢复 `true` 并配置 request 合法域名。**
3. 后端未配置微信 AppID/Secret 时自动进入开发模拟登录：`wx.login()` 的 code 传给 `/api/auth/wx-login` 即可换取 token，无需真实微信凭证。

### 4. 只想看视觉？

直接用浏览器打开 `docs/design-preview.html`，内含 4 个关键界面的手机框静态还原；`docs/icon-preview.png` 是 5 组 tabBar 图标。

## 配置说明

后端配置通过环境变量或 `server/.env` 提供：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | `sqlite:///./health_weight.db` | 换成 `postgresql+psycopg://...` 即可切 PostgreSQL |
| `SECRET_KEY` | 开发用随机串 | JWT 签名密钥，**生产环境必须替换** |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080`（7 天） | Token 有效期（分钟） |
| `WECHAT_APPID` / `WECHAT_SECRET` | 空 | 配置后走真实 `jscode2session`；留空启用开发模拟登录 |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | `admin` / `admin123` | 初始化管理员账号 |
| `CORS_ORIGINS` | `*` | 允许的来源，逗号分隔 |

## 数据模型（10 张表）

| 模型 | 说明 |
| --- | --- |
| `User` | 用户，含起始/目标体重、目标日期、每日热量目标、头像 emoji、角色 |
| `WeightRecord` | 体重记录，用户 + 日期唯一 |
| `CheckIn` | 每日打卡，用户 + 日期唯一，含心情、备注、当日体重快照 |
| `Recipe` / `Exercise` | 运营维护的食谱与运动建议内容 |
| `DietRecord` / `ExerciseRecord` | 用户每日饮食摄入与运动消耗流水 |
| `Achievement` / `UserAchievement` | 徽章定义与解锁记录（10 枚内置徽章） |
| `FavoriteRecipe` | 食谱收藏，用户 + 食谱唯一 |

## 测试与自检

```bash
cd server && pytest -q                              # 后端接口回归
cd admin  && npm run build                          # tsc --noEmit && vite build
python scripts/verify.py                            # 三端静态规范自检（含图标、页面四件套）
server/.venv/Scripts/python.exe scripts/check_api_contract.py   # 文档 ↔ 后端路由一致性
server/.venv/Scripts/python.exe scripts/generate_icons.py       # 重新生成 tabBar 图标（需 Pillow）
```

`verify.py` 校验 JSON 严格合法、页面四件套齐全、tabBar ≤ 5 项且图标真实存在、WXML/JS 未使用浏览器 API 与禁用表达式、接口声明完整。`check_api_contract.py` 会从 `docs/API.md` 提取接口标题并与 FastAPI 实际注册路由做双向比对，防止三端契约漂移。

## 生产化注意事项

1. `SECRET_KEY` 必须替换为强随机值并妥善保管。
2. 切换 PostgreSQL 时安装 `psycopg[binary]` 并修改 `DATABASE_URL`。
3. 小程序需配置服务器域名并要求 HTTPS；`urlCheck` 需恢复开启。
4. 真实微信登录需配置 `WECHAT_APPID` / `WECHAT_SECRET`。
5. 示例种子数据仅用于演示，上线前应通过管理端替换为真实内容。
6. 首版推荐仍是按分类取排序第一条，未做个性化推荐算法；统计接口为实时聚合，数据量大后应改为预聚合表。
