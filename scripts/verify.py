#!/usr/bin/env python3
"""仓库级静态自检：三端工程完整性与小程序原生规范合规性。

用法（在仓库任意目录）：
    python scripts/verify.py

仅做静态检查，不启动服务、不安装依赖。退出码 0 表示全部通过。
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MINIPROGRAM = ROOT / "miniprogram"
ADMIN = ROOT / "admin"
SERVER = ROOT / "server"

errors: list[str] = []
checks = 0


def check(condition: bool, message: str) -> None:
    global checks
    checks += 1
    if not condition:
        errors.append(message)


def rel(path: Path) -> str:
    return str(path.relative_to(ROOT)).replace("\\", "/")


# ---------- 1. 小程序：所有 JSON 严格合法 ----------
for json_file in sorted(MINIPROGRAM.rglob("*.json")):
    try:
        json.loads(json_file.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        check(False, f"[小程序] JSON 非法 {rel(json_file)}: {exc}")

# ---------- 2. app.json 工程约束 ----------
app_json_path = MINIPROGRAM / "app.json"
if not app_json_path.exists():
    check(False, "[小程序] 缺少 app.json")
else:
    app_config = json.loads(app_json_path.read_text(encoding="utf-8"))
    pages: list[str] = app_config.get("pages", [])
    check(bool(pages), "[小程序] app.json.pages 为空")
    check(
        app_config.get("lazyCodeLoading") == "requiredComponents",
        "[小程序] app.json 缺少 lazyCodeLoading=requiredComponents",
    )

    for page in pages:
        for ext in (".wxml", ".js", ".json", ".wxss"):
            check(
                (MINIPROGRAM / f"{page}{ext}").is_file(),
                f"[小程序] 页面缺少文件 {page}{ext}",
            )

    tab_list = app_config.get("tabBar", {}).get("list", [])
    check(len(tab_list) <= 5, f"[小程序] tabBar 超过微信上限 5 项（当前 {len(tab_list)}）")
    for item in tab_list:
        page_path = item.get("pagePath")
        check(page_path in pages, f"[小程序] tabBar.pagePath 未在 pages 声明: {page_path}")
        for icon_key in ("iconPath", "selectedIconPath"):
            if icon_key in item:
                check(
                    (MINIPROGRAM / item[icon_key]).is_file(),
                    f"[小程序] tabBar 图标文件不存在: {item[icon_key]}",
                )

# ---------- 3. 小程序：引用路径必须存在 ----------
for page_json in MINIPROGRAM.rglob("pages/**/*.json"):
    try:
        config = json.loads(page_json.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        continue  # 已在第 1 步报告
    for component_path in config.get("usingComponents", {}).values():
        if component_path.startswith("/"):
            target = MINIPROGRAM / component_path.lstrip("/")
        else:
            target = page_json.parent / component_path
        check(
            target.with_suffix(".wxml").is_file(),
            f"[小程序] usingComponents 指向不存在的组件: {component_path} ({rel(page_json)})",
        )

# ---------- 4. 小程序：WXML 禁用语法 ----------
WXML_BANNED = {
    r"\?\.": "可选链 ?.",
    r"\?\?": "空值合并 ??",
    r"=>": "箭头函数",
    # 注意：<button> / <input> / <image> / <form> 等是小程序原生组件，不在禁用列表
    r"<(div|span|p|h[1-6]|a|ul|ol|li|table|thead|tbody|tr|td|section|header|footer|nav|article|img|br|hr|iframe|select|option)\b": "HTML 标签",
    r"\bdocument\.": "document",
    r"\bwindow\.": "window",
    r"\blocalStorage\b": "localStorage",
    r"\bfetch\(": "fetch",
}
for wxml_file in sorted(MINIPROGRAM.rglob("*.wxml")):
    content = wxml_file.read_text(encoding="utf-8")
    for pattern, label in WXML_BANNED.items():
        check(
            re.search(pattern, content) is None,
            f"[小程序] WXML 含禁用语法 {label}: {rel(wxml_file)}",
        )

# ---------- 5. 小程序：JS 禁用浏览器 API ----------
JS_BANNED = {
    r"\bdocument\.": "document",
    r"\bwindow\.": "window",
    r"\blocalStorage\b": "localStorage",
    r"(?<!\.)\bfetch\(": "fetch",
}
for js_file in sorted(MINIPROGRAM.rglob("*.js")):
    content = js_file.read_text(encoding="utf-8")
    for pattern, label in JS_BANNED.items():
        check(
            re.search(pattern, content) is None,
            f"[小程序] JS 含浏览器 API {label}: {rel(js_file)}",
        )

# ---------- 6. 小程序：公共模块与接口路径 ----------
for required in (
    "utils/config.js",
    "utils/request.js",
    "utils/auth.js",
    "utils/api.js",
    "project.config.json",
    "sitemap.json",
):
    check((MINIPROGRAM / required).is_file(), f"[小程序] 缺少公共模块 {required}")

api_file = MINIPROGRAM / "utils/api.js"
if api_file.is_file():
    api_source = api_file.read_text(encoding="utf-8")
    for endpoint in (
        "/auth/wx-login", "/auth/me", "/users/me", "/weights", "/weights/trend",
        "/checkins", "/recipes", "/exercises", "/plans/today",
        "/users/goal", "/diet-records", "/exercise-records", "/achievements",
        "/favorites", "/favorites/ids", "/reports/weekly",
    ):
        check(
            endpoint in api_source,
            f"[小程序] utils/api.js 未声明契约接口 {endpoint}",
        )

# ---------- 6b. tabBar 图标资源 ----------
for icon_name in ("home", "chart", "checkin", "book", "me"):
    for suffix in ("", "-active"):
        check(
            (MINIPROGRAM / f"images/tab-{icon_name}{suffix}.png").is_file(),
            f"[小程序] 缺少 tabBar 图标 images/tab-{icon_name}{suffix}.png",
        )

# ---------- 7. 管理端：关键文件与脚本 ----------
for required in (
    "package.json", "vite.config.ts", "index.html", "tsconfig.json",
    "src/main.tsx", "src/App.tsx", "src/types/index.ts",
    "src/api/client.ts", "src/api/index.ts", "src/layouts/MainLayout.tsx",
    "src/pages/Login.tsx", "src/pages/Dashboard.tsx", "src/pages/Users.tsx",
    "src/pages/Recipes.tsx", "src/pages/Exercises.tsx", "src/pages/Checkins.tsx",
):
    check((ADMIN / required).is_file(), f"[管理端] 缺少文件 {required}")

package_json = ADMIN / "package.json"
if package_json.is_file():
    try:
        scripts = json.loads(package_json.read_text(encoding="utf-8")).get("scripts", {})
        check("dev" in scripts, "[管理端] package.json 缺少 dev 脚本")
        check("build" in scripts, "[管理端] package.json 缺少 build 脚本")
    except json.JSONDecodeError as exc:
        check(False, f"[管理端] package.json 非法: {exc}")

vite_config = ADMIN / "vite.config.ts"
if vite_config.is_file():
    source = vite_config.read_text(encoding="utf-8")
    check("/api" in source, "[管理端] vite.config.ts 未配置 /api 代理")
    check("8000" in source, "[管理端] vite.config.ts 代理目标未指向 8000 端口")

# ---------- 8. 后端：关键文件 ----------
for required in (
    "requirements.txt", ".env.example", "Dockerfile", "pytest.ini",
    "app/main.py", "app/config.py", "app/database.py", "app/models.py",
    "app/schemas.py", "app/security.py", "app/deps.py", "app/seed.py",
    "tests/test_api.py",
):
    check((SERVER / required).is_file(), f"[后端] 缺少文件 {required}")

# ---------- 汇总 ----------
print(f"仓库静态自检：共 {checks} 项检查")
if errors:
    print(f"发现 {len(errors)} 个问题：\n")
    for index, message in enumerate(errors, 1):
        print(f"  {index:2d}. {message}")
    sys.exit(1)
print("全部通过 ✓")
