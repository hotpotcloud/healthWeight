"""成就徽章接口：返回全部成就定义及当前用户解锁状态。"""

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Achievement, User, UserAchievement
from ..schemas import AchievementListOut, AchievementOut
from ..services import ensure_achievements

router = APIRouter(tags=["成就徽章"])


@router.get("/achievements", response_model=AchievementListOut)
def list_achievements(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # 旧库升级后即使未执行 seed，也保证 10 个成就定义存在（幂等）
    ensure_achievements(db)
    definitions = (
        db.execute(
            select(Achievement).order_by(
                Achievement.sort_order.asc(), Achievement.id.asc()
            )
        )
        .scalars()
        .all()
    )
    earned_rows = (
        db.execute(
            select(UserAchievement).where(UserAchievement.user_id == user.id)
        )
        .scalars()
        .all()
    )
    earned = {row.achievement_id: row.earned_at for row in earned_rows}

    items = [
        AchievementOut(
            id=item.id,
            code=item.code,
            title=item.title,
            description=item.description,
            emoji=item.emoji,
            condition_type=item.condition_type,
            threshold=item.threshold,
            unlocked=item.id in earned,
            earned_at=earned.get(item.id),
        )
        for item in definitions
    ]
    return AchievementListOut(
        items=items,
        total=len(items),
        unlocked_count=sum(1 for item in items if item.unlocked),
    )
