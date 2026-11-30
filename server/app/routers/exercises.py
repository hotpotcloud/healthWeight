"""运动建议接口：小程序只读已发布内容，管理端可 CRUD。"""

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, require_admin
from ..models import Exercise, User
from ..schemas import (
    ExerciseCreate,
    ExerciseListOut,
    ExerciseOut,
    ExerciseUpdate,
)

router = APIRouter(prefix="/exercises", tags=["运动建议"])


def _get_or_404(db: Session, exercise_id: int) -> Exercise:
    exercise = db.get(Exercise, exercise_id)
    if exercise is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="运动建议不存在")
    return exercise


@router.get("", response_model=ExerciseListOut)
def list_exercises(
    category: str | None = None,
    intensity: str | None = None,
    keyword: str | None = Query(default=None, max_length=64),
    published_only: bool = True,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conditions = []
    if published_only:
        conditions.append(Exercise.is_published.is_(True))
    if category:
        conditions.append(Exercise.category == category)
    if intensity:
        conditions.append(Exercise.intensity == intensity)
    if keyword:
        conditions.append(Exercise.title.like(f"%{keyword}%"))

    total = db.scalar(
        select(func.count()).select_from(Exercise).where(*conditions)
    ) or 0
    rows = (
        db.execute(
            select(Exercise)
            .where(*conditions)
            .order_by(Exercise.id.asc())
            .offset(skip)
            .limit(limit)
        )
        .scalars()
        .all()
    )
    return ExerciseListOut(items=[ExerciseOut.model_validate(r) for r in rows], total=total)


@router.get("/{exercise_id}", response_model=ExerciseOut)
def get_exercise(
    exercise_id: int,
    _user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return ExerciseOut.model_validate(_get_or_404(db, exercise_id))


@router.post("", response_model=ExerciseOut, status_code=status.HTTP_201_CREATED)
def create_exercise(
    payload: ExerciseCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    exercise = Exercise(**payload.model_dump())
    db.add(exercise)
    db.commit()
    db.refresh(exercise)
    return ExerciseOut.model_validate(exercise)


@router.put("/{exercise_id}", response_model=ExerciseOut)
def update_exercise(
    exercise_id: int,
    payload: ExerciseUpdate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    exercise = _get_or_404(db, exercise_id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(exercise, field, value)
    db.commit()
    db.refresh(exercise)
    return ExerciseOut.model_validate(exercise)


@router.delete("/{exercise_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_exercise(
    exercise_id: int,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    exercise = _get_or_404(db, exercise_id)
    db.delete(exercise)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
