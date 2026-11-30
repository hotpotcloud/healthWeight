"""小程序首页聚合接口。"""

from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import (
    DietRecord,
    Exercise,
    ExerciseRecord,
    FavoriteRecipe,
    Recipe,
    User,
    UserAchievement,
)
from ..schemas import ExerciseOut, PlanTodayOut, RecipeOut, UserOut
from ..services import (
    compute_goal_progress,
    compute_streak,
    get_daily_tip,
    get_latest_weight,
)

router = APIRouter(tags=["首页聚合"])

_RECIPE_CATEGORIES = ("breakfast", "lunch", "dinner", "snack")


@router.get("/plans/today", response_model=PlanTodayOut)
def plan_today(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    streak, today_checked = compute_streak(db, user.id, today)

    recipes: dict[str, RecipeOut | None] = {}
    for category in _RECIPE_CATEGORIES:
        row = (
            db.execute(
                select(Recipe)
                .where(
                    Recipe.is_published.is_(True),
                    Recipe.category == category,
                )
                .order_by(Recipe.sort_order.asc(), Recipe.id.asc())
                .limit(1)
            )
            .scalars()
            .first()
        )
        recipes[category] = RecipeOut.model_validate(row) if row else None

    exercises = (
        db.execute(
            select(Exercise)
            .where(Exercise.is_published.is_(True))
            .order_by(Exercise.id.asc())
            .limit(3)
        )
        .scalars()
        .all()
    )

    today_intake = db.scalar(
        select(func.coalesce(func.sum(DietRecord.calories), 0)).where(
            DietRecord.user_id == user.id,
            DietRecord.recorded_date == today,
        )
    ) or 0
    today_burn = db.scalar(
        select(func.coalesce(func.sum(ExerciseRecord.calories_burned), 0)).where(
            ExerciseRecord.user_id == user.id,
            ExerciseRecord.recorded_date == today,
        )
    ) or 0
    unlocked_count = db.scalar(
        select(func.count())
        .select_from(UserAchievement)
        .where(UserAchievement.user_id == user.id)
    ) or 0
    favorite_count = db.scalar(
        select(func.count())
        .select_from(FavoriteRecipe)
        .where(FavoriteRecipe.user_id == user.id)
    ) or 0

    return PlanTodayOut(
        date=today,
        user=UserOut.model_validate(user),
        latest_weight_kg=get_latest_weight(db, user.id),
        target_weight_kg=user.target_weight_kg,
        today_checked=today_checked,
        streak=streak,
        recipes=recipes,
        exercises=[ExerciseOut.model_validate(row) for row in exercises],
        goal_progress=compute_goal_progress(db, user),
        today_intake=int(today_intake),
        today_burn=int(today_burn),
        daily_calorie_goal=user.daily_calorie_goal,
        daily_tip=get_daily_tip(today),
        unlocked_achievement_count=unlocked_count,
        favorite_count=favorite_count,
    )
