#!/usr/bin/env python3
"""校验 docs/API.md 与 FastAPI 实际注册路由是否一致，防止三端契约漂移。

用法：
    python scripts/check_api_contract.py

需要先在 server/ 安装依赖（README「快速启动」第 1 步）。
退出码 0 表示文档与实现完全一致。
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SERVER = ROOT / "server"
DOC = ROOT / "docs" / "API.md"

sys.path.insert(0, str(SERVER))

try:
    from app.main import app  # noqa: E402
except ImportError as exc:
    print(f"无法导入后端应用：{exc}")
    print("请先在 server/ 目录安装依赖：uv pip install -r requirements.txt")
    sys.exit(2)


def normalize(path: str) -> str:
    """路径参数名统一为 {}，便于文档与实现比对。"""
    return re.sub(r"\{[^}]+\}", "{}", path).rstrip("/") or "/"


# 文档中的路径省略了 /api 前缀（见 API.md 顶部 Base URL 说明）
documented: set[tuple[str, str]] = set()
for line in DOC.read_text(encoding="utf-8").splitlines():
    match = re.match(r"^###\s+(GET|POST|PUT|DELETE)\s+`([^`]+)`", line.strip())
    if match:
        method, path = match.group(1), match.group(2)
        documented.add((method, normalize("/api" + path)))

implemented: set[tuple[str, str]] = set()
for path, operations in app.openapi()["paths"].items():
    for method in operations:
        if method.upper() in {"GET", "POST", "PUT", "DELETE", "PATCH"}:
            implemented.add((method.upper(), normalize(path)))

only_in_doc = sorted(documented - implemented)
only_in_code = sorted(implemented - documented)

print(f"文档声明接口 {len(documented)} 个，后端注册接口 {len(implemented)} 个")
if only_in_doc:
    print("\n文档有、实现没有：")
    for method, path in only_in_doc:
        print(f"  {method:6s} {path}")
if only_in_code:
    print("\n实现有、文档没有：")
    for method, path in only_in_code:
        print(f"  {method:6s} {path}")

if only_in_doc or only_in_code:
    sys.exit(1)
print("接口契约一致 ✓")
