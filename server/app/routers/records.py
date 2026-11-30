"""饮食记录与运动记录接口（用户只能访问自己的数据）。"""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import DietRecord, ExerciseRecord, User
from ..schemas import (
    DietListOut,
    DietRecordCreate,
    DietRecordOut,
    ExerciseRecordCreate,
    ExerciseRecordListOut,
    ExerciseRecordOut,
)
from ..services import evaluate_achievements

router = APIRouter(tags=["饮食与运动记录"])

_MEAL_TYPES = ("breakfast", "lunch", "dinner", "snack")


@router.get("/diet-records", response_model=DietListOut)
def list_diet_records(
    day: date | None = Query(default=None, alias="date"),
    limit: int = Query(50, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target_day = day or date.today()
    condition = (
        DietRecord.user_id == user.id,
        DietRecord.recorded_date == target_day,
    )
    total = db.scalar(
        select(func.count()).select_from(DietRecord).where(*condition)
    ) or 0
    rows = (
        db.execute(
            select(DietRecord)
            .where(*condition)
            .order_by(DietRecord.id.asc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    total_calories = db.scalar(
        select(func.coalesce(func.sum(DietRecord.calories), 0)).where(*condition)
    ) or 0

    by_meal = {meal: 0 for meal in _MEAL_TYPES}
    meal_sums = db.execute(
        select(
            DietRecord.meal_type,
            func.coalesce(func.sum(DietRecord.calories), 0),
        )
        .where(*condition)
        .group_by(DietRecord.meal_type)
    ).all()
    for meal_type, calories in meal_sums:
        by_meal[meal_type] = int(calories)

    return DietListOut(
        items=[DietRecordOut.model_validate(row) for row in rows],
        total=total,
        total_calories=int(total_calories),
        goal_calories=user.daily_calorie_goal,
        by_meal=by_meal,
    )


@router.post("/diet-records", response_model=DietRecordOut, status_code=status.HTTP_201_CREATED)
def create_diet_record(
    payload: DietRecordCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = DietRecord(
        user_id=user.id,
        meal_type=payload.meal_type,
        food_name=payload.food_name,
        calories=payload.calories,
        recorded_date=payload.recorded_date or date.today(),
        note=payload.note or "",
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    evaluate_achievements(db, user.id)
    return DietRecordOut.model_validate(record)


@router.delete("/diet-records/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_diet_record(
    record_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = db.get(DietRecord, record_id)
    if record is None or record.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="记录不存在")
    db.delete(record)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/exercise-records", response_model=ExerciseRecordListOut)
def list_exercise_records(
    day: date | None = Query(default=None, alias="date"),
    limit: int = Query(50, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target_day = day or date.today()
    condition = (
        ExerciseRecord.user_id == user.id,
        ExerciseRecord.recorded_date == target_day,
    )
    total = db.scalar(
        select(func.count()).select_from(ExerciseRecord).where(*condition)
    ) or 0
    rows = (
        db.execute(
            select(ExerciseRecord)
            .where(*condition)
            .order_by(ExerciseRecord.id.asc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    total_minutes = db.scalar(
        select(func.coalesce(func.sum(ExerciseRecord.duration_min), 0)).where(*condition)
    ) or 0
    total_burned = db.scalar(
        select(func.coalesce(func.sum(ExerciseRecord.calories_burned), 0)).where(*condition)
    ) or 0
    return ExerciseRecordListOut(
        items=[ExerciseRecordOut.model_validate(row) for row in rows],
        total=total,
        total_minutes=int(total_minutes),
        total_burned=int(total_burned),
    )


@router.post("/exercise-records", response_model=ExerciseRecordOut, status_code=status.HTTP_201_CREATED)
def create_exercise_record(
    payload: ExerciseRecordCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = ExerciseRecord(
        user_id=user.id,
        exercise_name=payload.exercise_name,
        duration_min=payload.duration_min,
        calories_burned=payload.calories_burned,
        recorded_date=payload.recorded_date or date.today(),
        note=payload.note or "",
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    evaluate_achievements(db, user.id)
    return ExerciseRecordOut.model_validate(record)


@router.delete("/exercise-records/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_exercise_record(
    record_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = db.get(ExerciseRecord, record_id)
    if record is None or record.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="记录不存在")
    db.delete(record)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
