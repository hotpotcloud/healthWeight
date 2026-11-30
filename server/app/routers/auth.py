"""认证与用户接口。"""

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..config import Settings, get_settings
from ..database import get_db
from ..deps import get_current_user, require_admin
from ..models import User
from ..schemas import (
    AdminLoginIn,
    TokenOut,
    UserListOut,
    UserOut,
    UserUpdate,
    WxLoginIn,
)
from ..security import create_access_token, verify_password

router = APIRouter(tags=["认证与用户"])


def _token_for(user: User) -> TokenOut:
    return TokenOut(
        access_token=create_access_token(user.id),
        user=UserOut.model_validate(user),
    )


def _exchange_wechat_code(code: str, settings: Settings) -> str:
    """调用微信 jscode2session 换取 openid。"""
    try:
        with httpx.Client(timeout=5.0) as client:
            response = client.get(
                "https://api.weixin.qq.com/sns/jscode2session",
                params={
                    "appid": settings.wechat_appid,
                    "secret": settings.wechat_secret,
                    "js_code": code,
                    "grant_type": "authorization_code",
                },
            )
            data = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"微信登录服务不可用：{exc}",
        ) from exc

    openid = data.get("openid")
    if not openid:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"微信登录失败：{data.get('errmsg', '未知错误')}",
        )
    return openid


@router.post("/auth/wx-login", response_model=TokenOut)
def wx_login(payload: WxLoginIn, db: Session = Depends(get_db)):
    """小程序登录。未配置微信凭证时进入开发模拟登录模式。"""
    settings = get_settings()
    openid = (
        _exchange_wechat_code(payload.code, settings)
        if settings.wechat_enabled
        else f"mock_{payload.code}"
    )

    user = db.execute(
        select(User).where(User.openid == openid)
    ).scalar_one_or_none()
    if user is None:
        user = User(
            openid=openid,
            nickname=payload.nickname or "减重伙伴",
            avatar_url=payload.avatar_url or "",
            role="user",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    return _token_for(user)


@router.post("/auth/admin-login", response_model=TokenOut)
def admin_login(payload: AdminLoginIn, db: Session = Depends(get_db)):
    user = db.execute(
        select(User).where(User.username == payload.username)
    ).scalar_one_or_none()
    if (
        user is None
        or not verify_password(payload.password, user.password_hash)
        or user.role != "admin"
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="用户名或密码错误"
        )
    return _token_for(user)


@router.get("/auth/me", response_model=UserOut)
def read_me(user: User = Depends(get_current_user)):
    return UserOut.model_validate(user)


@router.put("/users/me", response_model=UserOut)
def update_me(
    payload: UserUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.get("/users", response_model=UserListOut)
def list_users(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    keyword: str | None = Query(default=None, max_length=64),
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    conditions = []
    if keyword:
        pattern = f"%{keyword}%"
        conditions.append(
            or_(User.nickname.like(pattern), User.openid.like(pattern))
        )
    total = db.scalar(
        select(func.count()).select_from(User).where(*conditions)
    ) or 0
    rows = (
        db.execute(
            select(User)
            .where(*conditions)
            .order_by(User.id.asc())
            .offset(skip)
            .limit(limit)
        )
        .scalars()
        .all()
    )
    return UserListOut(items=[UserOut.model_validate(r) for r in rows], total=total)
