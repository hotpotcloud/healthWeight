"""小程序首页聚合接口。"""

from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Exercise, Recipe, User
from ..schemas import ExerciseOut, PlanTodayOut, RecipeOut, UserOut
from ..services import compute_streak, get_latest_weight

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

    return PlanTodayOut(
        date=today,
        user=UserOut.model_validate(user),
        latest_weight_kg=get_latest_weight(db, user.id),
        target_weight_kg=user.target_weight_kg,
        today_checked=today_checked,
        streak=streak,
        recipes=recipes,
        exercises=[ExerciseOut.model_validate(row) for row in exercises],
    )
