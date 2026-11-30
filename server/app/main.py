"""FastAPI 应用入口。"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import __version__
from .config import get_settings
from .database import init_db
from .routers import auth, checkins, exercises, plans, recipes, stats, weights
from .seed import ensure_admin

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # 启动时建表并确保管理员账号存在（不自动写入示例业务数据）
    init_db()
    ensure_admin()
    yield


app = FastAPI(
    title="healthWeight API",
    version=__version__,
    description="减重陪伴打卡应用后端：体重记录、每日打卡、减脂食谱与运动建议。",
    lifespan=lifespan,
)

_allow_all = settings.cors_origin_list == ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=not _allow_all,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", tags=["系统"])
def health_check():
    return {"status": "ok", "app": "health-weight", "version": __version__}


@app.get("/", include_in_schema=False)
def root():
    return {
        "app": "health-weight",
        "version": __version__,
        "docs": "/docs",
        "health": "/api/health",
    }


for _module in (auth, weights, checkins, recipes, exercises, plans, stats):
    app.include_router(_module.router, prefix="/api")
