"""管理端统计概览接口。"""

from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import require_admin
from ..models import (
    CheckIn,
    DietRecord,
    Exercise,
    ExerciseRecord,
    FavoriteRecipe,
    Recipe,
    User,
    UserAchievement,
    WeightRecord,
)
from ..schemas import AdminCheckInOut, CheckInOut, StatsOverviewOut

router = APIRouter(tags=["统计"])


def _count(db: Session, model) -> int:
    return db.scalar(select(func.count()).select_from(model)) or 0


@router.get("/stats/overview", response_model=StatsOverviewOut)
def stats_overview(
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    today = date.today()
    recent_rows = (
        db.execute(
            select(CheckIn, User.nickname)
            .join(User, User.id == CheckIn.user_id)
            .order_by(CheckIn.checkin_date.desc(), CheckIn.id.desc())
            .limit(5)
        )
        .all()
    )
    avg_weight = db.scalar(select(func.avg(WeightRecord.weight_kg)))

    return StatsOverviewOut(
        user_count=_count(db, User),
        checkin_count=_count(db, CheckIn),
        today_checkin_count=db.scalar(
            select(func.count())
            .select_from(CheckIn)
            .where(CheckIn.checkin_date == today)
        ) or 0,
        weight_record_count=_count(db, WeightRecord),
        recipe_count=_count(db, Recipe),
        exercise_count=_count(db, Exercise),
        avg_weight_kg=round(float(avg_weight), 2) if avg_weight is not None else None,
        recent_checkins=[
            AdminCheckInOut(
                **CheckInOut.model_validate(row).model_dump(), nickname=nickname
            )
            for row, nickname in recent_rows
        ],
        diet_record_count=_count(db, DietRecord),
        exercise_record_count=_count(db, ExerciseRecord),
        unlocked_achievement_count=_count(db, UserAchievement),
        favorite_count=_count(db, FavoriteRecipe),
    )
