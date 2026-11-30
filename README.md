# healthWeight · 减重陪伴打卡应用

面向减重用户的小程序端 + 面向运营人员的 B 端管理端，提供体重记录、每日陪伴打卡、减脂食谱与运动建议等能力。

## 技术栈

| 端 | 目录 | 技术选型 |
| --- | --- | --- |
| 后端服务 | `server/` | Python 3.11+ / FastAPI / SQLAlchemy 2.0 / Pydantic v2 / SQLite（可切 PostgreSQL） / JWT |
| 微信小程序 | `miniprogram/` | 原生微信小程序（基于 `workbuddy-native-basic@1.0.0`） |
| B 端管理端 | `admin/` | React 18 / TypeScript / Vite / Ant Design 5 / React Router |

三端通过同一套 REST API 通信，接口契约见 [`docs/API.md`](docs/API.md)，整体设计见 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)。

## 目录结构

```text
healthWeight/
├── server/                 # FastAPI 后端
│   ├── app/
│   │   ├── main.py         # 应用入口、CORS、路由注册
│   │   ├── config.py       # 配置（环境变量）
│   │   ├── database.py     # 引擎 / Session / Base
│   │   ├── models.py       # 5 类 ORM 模型
│   │   ├── schemas.py      # 请求 / 响应模型
│   │   ├── security.py     # JWT、密码哈希
│   │   ├── deps.py         # 依赖注入与权限校验
│   │   ├── seed.py         # 种子数据
│   │   └── routers/        # 分模块路由
│   ├── tests/              # pytest 接口测试
│   ├── requirements.txt
│   ├── .env.example
│   └── Dockerfile
├── miniprogram/            # 原生微信小程序
│   ├── pages/              # 首页 / 体重 / 打卡 / 食谱 / 运动 / 我的
│   ├── utils/              # 请求封装、接口定义、登录态
│   └── app.json / app.js / app.wxss
├── admin/                  # B 端管理端
│   └── src/
│       ├── api/            # API client 与接口
│       ├── types/          # TypeScript 类型
│       ├── layouts/        # 后台布局
│       └── pages/          # 登录 / 概览 / 用户 / 食谱 / 运动 / 打卡
├── docs/                   # 架构与接口文档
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

### 2. 启动 B 端管理端（端口 5173）

```bash
cd admin
npm install
npm run dev
```

Vite 已配置 `/api` 代理到 `http://127.0.0.1:8000`，无需处理跨域。

- 默认管理员账号：`admin` / `admin123`（可在 `server/.env` 中修改，见 `ADMIN_PASSWORD`）

### 3. 运行微信小程序

用微信开发者工具「导入项目」选择 `miniprogram/` 目录，AppID 可使用测试号（`project.config.json` 中已设为 `touristappid`）。

1. 在 `miniprogram/utils/config.js` 中确认 `baseURL` 指向本机后端（默认 `http://127.0.0.1:8000/api`）。
2. 工程已在 `miniprogram/project.config.json` 中将 `urlCheck` 设为 `false`，本地 HTTP 请求可直接联通；若导入后仍被拦截，检查「详情 → 本地设置 → 不校验合法域名」。**正式发布前必须恢复 `urlCheck: true` 并配置 request 合法域名。**
3. 后端在 **未配置微信 AppID/Secret** 时自动进入开发模拟登录模式：小程序把 `wx.login()` 的 code 传给 `/api/auth/wx-login`，后端据此创建/登录模拟用户，无需真实微信凭证即可联调。

## 配置说明

后端配置全部通过环境变量或 `server/.env` 提供：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | `sqlite:///./health_weight.db` | 数据库连接串，换成 `postgresql+psycopg://...` 即可切 PostgreSQL |
| `SECRET_KEY` | 开发用随机串 | JWT 签名密钥，**生产环境必须替换** |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080`（7 天） | Token 有效期（分钟） |
| `WECHAT_APPID` / `WECHAT_SECRET` | 空 | 配置后走真实 `jscode2session`；留空则启用开发模拟登录 |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | `admin` / `admin123` | 初始化管理员账号 |
| `CORS_ORIGINS` | `*` | 允许的来源，逗号分隔 |

## 数据模型

| 模型 | 说明 |
| --- | --- |
| `User` | 用户（小程序 openid 或管理端账号），含身高、目标体重、角色 |
| `WeightRecord` | 体重记录，按用户 + 日期记录 |
| `CheckIn` | 每日打卡，用户 + 日期唯一，含心情、饮食/运动备注、当日体重快照 |
| `Recipe` | 减脂食谱，按早/午/晚/加餐分类，含热量与三大营养素 |
| `Exercise` | 运动建议，按有氧/力量/拉伸分类，含强度、时长、消耗热量 |

## 测试

```bash
cd server
pytest -q                 # 接口测试（使用临时 SQLite 库，不污染开发数据）
```

管理端构建校验：

```bash
cd admin
npm run build             # tsc --noEmit && vite build
```

仓库级静态自检（三端工程完整性 + 小程序原生规范合规性，纯静态、不装依赖）：

```bash
python scripts/verify.py
```

该脚本校验：所有 JSON 严格合法、`app.json.pages` 与页面四件套齐全、`tabBar` 不超过 5 项且图标真实存在、WXML/JS 未使用浏览器 API 与禁用表达式、三端关键文件齐备。建议提交前执行。

## 生产化注意事项

1. `SECRET_KEY` 必须替换为强随机值并妥善保管。
2. 切换 PostgreSQL 时安装 `psycopg[binary]` 并修改 `DATABASE_URL`。
3. 小程序需配置服务器域名并要求 HTTPS；`urlCheck` 需恢复开启。
4. 真实微信登录需配置 `WECHAT_APPID` / `WECHAT_SECRET`，并按需补充用户信息解密逻辑。
5. 示例种子数据仅用于演示，上线前应通过管理端替换为真实内容。
