"""目标管理接口：目标设置与实时进度。"""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import User
from ..schemas import GoalOut, GoalUpdate
from ..services import compute_goal_progress, get_latest_weight

router = APIRouter(prefix="/users", tags=["目标管理"])


def _goal_out(db: Session, user: User) -> GoalOut:
    return GoalOut(
        start_weight_kg=user.start_weight_kg,
        target_weight_kg=user.target_weight_kg,
        target_date=user.target_date,
        daily_calorie_goal=user.daily_calorie_goal,
        height_cm=user.height_cm,
        latest_weight_kg=get_latest_weight(db, user.id),
        progress=compute_goal_progress(db, user),
    )


@router.get("/goal", response_model=GoalOut)
def get_goal(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _goal_out(db, user)


@router.put("/goal", response_model=GoalOut)
def update_goal(
    payload: GoalUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(user, field, value)
    db.commit()
    db.refresh(user)
    return _goal_out(db, user)
