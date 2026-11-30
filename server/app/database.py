"""数据库引擎、会话工厂与声明式基类。"""

from collections.abc import Generator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings

settings = get_settings()

# SQLite 在多线程（FastAPI 线程池）下需关闭 check_same_thread
connect_args: dict = (
    {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
)

engine = create_engine(
    settings.database_url,
    connect_args=connect_args,
    pool_pre_ping=True,
    echo=False,
)

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    """所有 ORM 模型的基类。"""


def get_db() -> Generator[Session, None, None]:
    """每个请求一个会话，结束后关闭。测试可通过 dependency_overrides 替换。"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# v0.2.0 为 users 表新增的列。DDL 均为可空列或带常量默认值的列，
# 因此可以在已有数据的 SQLite 表上安全执行 ADD COLUMN。
_USER_NEW_COLUMNS: tuple[tuple[str, str], ...] = (
    ("start_weight_kg", "FLOAT"),
    ("target_date", "DATE"),
    ("daily_calorie_goal", "INTEGER"),
    ("avatar_emoji", "VARCHAR(16) NOT NULL DEFAULT '🌿'"),
)


def _migrate_users_columns() -> None:
    """幂等轻量迁移：补齐已存在 users 表缺失的新列。

    create_all() 不会为已存在的表新增列；新库由 create_all 一次性建好，
    此时所有列均已存在，本函数直接跳过。
    """
    inspector = inspect(engine)
    if "users" not in inspector.get_table_names():
        return
    existing = {column["name"] for column in inspector.get_columns("users")}
    missing = [
        (name, ddl) for name, ddl in _USER_NEW_COLUMNS if name not in existing
    ]
    if not missing:
        return
    with engine.begin() as connection:
        for name, ddl in missing:
            connection.execute(text(f"ALTER TABLE users ADD COLUMN {name} {ddl}"))


def init_db() -> None:
    """创建所有表（已存在则跳过），随后为旧库补齐 users 新增列。"""
    Base.metadata.create_all(bind=engine)
    _migrate_users_columns()
