"""体重记录接口（用户只能访问自己的数据）。"""

from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import User, WeightRecord
from ..schemas import (
    TrendItem,
    TrendOut,
    WeightCreate,
    WeightListOut,
    WeightOut,
)
from ..services import evaluate_achievements

router = APIRouter(prefix="/weights", tags=["体重记录"])


@router.get("", response_model=WeightListOut)
def list_weights(
    limit: int = Query(30, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    condition = WeightRecord.user_id == user.id
    total = db.scalar(
        select(func.count()).select_from(WeightRecord).where(condition)
    ) or 0
    rows = (
        db.execute(
            select(WeightRecord)
            .where(condition)
            .order_by(WeightRecord.recorded_date.desc(), WeightRecord.id.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    return WeightListOut(items=[WeightOut.model_validate(r) for r in rows], total=total)


@router.get("/trend", response_model=TrendOut)
def weight_trend(
    days: int = Query(30, ge=1, le=365),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """注意：本路由必须注册在 /{record_id} 之前，避免路径参数吞掉 trend。"""
    start = date.today() - timedelta(days=days - 1)
    rows = (
        db.execute(
            select(WeightRecord)
            .where(
                WeightRecord.user_id == user.id,
                WeightRecord.recorded_date >= start,
            )
            .order_by(WeightRecord.recorded_date.asc(), WeightRecord.id.asc())
        )
        .scalars()
        .all()
    )
    items = [TrendItem(date=r.recorded_date, weight_kg=r.weight_kg) for r in rows]
    start_kg = items[0].weight_kg if items else None
    latest_kg = items[-1].weight_kg if items else None
    change_kg = round(latest_kg - start_kg, 2) if items else None
    return TrendOut(
        items=items,
        start_kg=start_kg,
        latest_kg=latest_kg,
        change_kg=change_kg,
        target_kg=user.target_weight_kg,
    )


@router.post("", response_model=WeightOut, status_code=status.HTTP_201_CREATED)
def upsert_weight(
    payload: WeightCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    day = payload.recorded_date or date.today()
    record = db.execute(
        select(WeightRecord).where(
            WeightRecord.user_id == user.id,
            WeightRecord.recorded_date == day,
        )
    ).scalar_one_or_none()

    if record is None:
        record = WeightRecord(
            user_id=user.id,
            weight_kg=payload.weight_kg,
            recorded_date=day,
            note=payload.note or "",
        )
        db.add(record)
    else:
        record.weight_kg = payload.weight_kg
        if payload.note is not None:
            record.note = payload.note

    db.commit()
    db.refresh(record)
    evaluate_achievements(db, user.id)
    return WeightOut.model_validate(record)


@router.delete("/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_weight(
    record_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record = db.get(WeightRecord, record_id)
    if record is None or record.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="记录不存在")
    db.delete(record)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
