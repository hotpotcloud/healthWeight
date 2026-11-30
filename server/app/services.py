"""可复用的业务计算：连续打卡天数、最新体重等。"""

from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import CheckIn, WeightRecord


def compute_streak(
    db: Session, user_id: int, today: date | None = None
) -> tuple[int, bool]:
    """返回 (连续打卡天数, 今日是否已打卡)。

    若今天已打卡，从今天往前数；否则从昨天往前数（允许当天尚未打卡时保留连续记录）。
    """
    today = today or date.today()
    rows = db.execute(
        select(CheckIn.checkin_date).where(CheckIn.user_id == user_id)
    ).scalars().all()
    checked_dates: set[date] = set(rows)
    today_checked = today in checked_dates
    cursor = today if today_checked else today - timedelta(days=1)
    streak = 0
    while cursor in checked_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak, today_checked


def get_latest_weight(db: Session, user_id: int) -> float | None:
    value = db.execute(
        select(WeightRecord.weight_kg)
        .where(WeightRecord.user_id == user_id)
        .order_by(WeightRecord.recorded_date.desc(), WeightRecord.id.desc())
        .limit(1)
    ).scalar_one_or_none()
    return float(value) if value is not None else None


def today_checkin_exists(db: Session, user_id: int, day: date | None = None) -> bool:
    day = day or date.today()
    return (
        db.execute(
            select(CheckIn.id).where(
                CheckIn.user_id == user_id, CheckIn.checkin_date == day
            )
        ).scalar_one_or_none()
        is not None
    )
