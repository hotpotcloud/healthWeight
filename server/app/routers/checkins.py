"""每日打卡接口。"""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, require_admin
from ..models import CheckIn, User
from ..schemas import (
    AdminCheckInListOut,
    AdminCheckInOut,
    CheckInCreate,
    CheckInListOut,
    CheckInOut,
)
from ..services import compute_streak, evaluate_achievements

router = APIRouter(tags=["打卡"])


def _admin_checkin_out(row: CheckIn, nickname: str) -> AdminCheckInOut:
    return AdminCheckInOut(
        **CheckInOut.model_validate(row).model_dump(), nickname=nickname
    )


@router.get("/checkins", response_model=CheckInListOut)
def list_checkins(
    limit: int = Query(30, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    condition = CheckIn.user_id == user.id
    total = db.scalar(
        select(func.count()).select_from(CheckIn).where(condition)
    ) or 0
    rows = (
        db.execute(
            select(CheckIn)
            .where(condition)
            .order_by(CheckIn.checkin_date.desc(), CheckIn.id.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    streak, today_checked = compute_streak(db, user.id)
    return CheckInListOut(
        items=[CheckInOut.model_validate(r) for r in rows],
        total=total,
        streak=streak,
        today_checked=today_checked,
    )


@router.post("/checkins", response_model=CheckInOut, status_code=status.HTTP_201_CREATED)
def upsert_checkin(
    payload: CheckInCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    day = payload.checkin_date or date.today()
    record = db.execute(
        select(CheckIn).where(
            CheckIn.user_id == user.id, CheckIn.checkin_date == day
        )
    ).scalar_one_or_none()

    values = payload.model_dump(exclude_unset=True, exclude={"checkin_date"})
    if record is None:
        record = CheckIn(
            user_id=user.id,
            checkin_date=day,
            weight_kg=payload.weight_kg,
            mood=payload.mood,
            diet_note=payload.diet_note or "",
            exercise_note=payload.exercise_note or "",
        )
        db.add(record)
    else:
        for field, value in values.items():
            setattr(record, field, "" if value is None and field in ("diet_note", "exercise_note") else value)

    db.commit()
    db.refresh(record)
    evaluate_achievements(db, user.id)
    return CheckInOut.model_validate(record)


@router.delete("/checkins/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_checkin(
    record_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = db.get(CheckIn, record_id)
    if record is None or record.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="记录不存在")
    db.delete(record)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/admin/checkins", response_model=AdminCheckInListOut)
def admin_list_checkins(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    user_id: int | None = None,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    condition = CheckIn.id > 0
    if user_id is not None:
        condition = CheckIn.user_id == user_id
    total = db.scalar(
        select(func.count()).select_from(CheckIn).where(condition)
    ) or 0
    rows = (
        db.execute(
            select(CheckIn, User.nickname)
            .join(User, User.id == CheckIn.user_id)
            .where(condition)
            .order_by(CheckIn.checkin_date.desc(), CheckIn.id.desc())
            .offset(skip)
            .limit(limit)
        )
        .all()
    )
    return AdminCheckInListOut(
        items=[_admin_checkin_out(row, nickname) for row, nickname in rows],
        total=total,
    )
