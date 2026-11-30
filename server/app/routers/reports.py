"""数据周报接口：以 week_end 为结束日的近 7 天（含）汇总。"""

from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import CheckIn, DietRecord, ExerciseRecord, User, WeightRecord
from ..schemas import WeeklyDayOut, WeeklyReportOut

router = APIRouter(tags=["数据周报"])


@router.get("/reports/weekly", response_model=WeeklyReportOut)
def weekly_report(
    week_end: date | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    end = week_end or date.today()
    start = end - timedelta(days=6)
    days = [start + timedelta(days=index) for index in range(7)]

    # 体重：按日期升序，同一天多条时取最后一条
    weight_rows = (
        db.execute(
            select(WeightRecord)
            .where(
                WeightRecord.user_id == user.id,
                WeightRecord.recorded_date >= start,
                WeightRecord.recorded_date <= end,
            )
            .order_by(WeightRecord.recorded_date.asc(), WeightRecord.id.asc())
        )
        .scalars()
        .all()
    )
    weight_by_date = {row.recorded_date: row.weight_kg for row in weight_rows}

    checked_dates = set(
        db.execute(
            select(CheckIn.checkin_date).where(
                CheckIn.user_id == user.id,
                CheckIn.checkin_date >= start,
                CheckIn.checkin_date <= end,
            )
        )
        .scalars()
        .all()
    )

    intake_by_date = {
        row[0]: int(row[1])
        for row in db.execute(
            select(
                DietRecord.recorded_date,
                func.coalesce(func.sum(DietRecord.calories), 0),
            )
            .where(
                DietRecord.user_id == user.id,
                DietRecord.recorded_date >= start,
                DietRecord.recorded_date <= end,
            )
            .group_by(DietRecord.recorded_date)
        ).all()
    }
    burn_by_date = {
        row[0]: int(row[1])
        for row in db.execute(
            select(
                ExerciseRecord.recorded_date,
                func.coalesce(func.sum(ExerciseRecord.calories_burned), 0),
            )
            .where(
                ExerciseRecord.user_id == user.id,
                ExerciseRecord.recorded_date >= start,
                ExerciseRecord.recorded_date <= end,
            )
            .group_by(ExerciseRecord.recorded_date)
        ).all()
    }

    diet_record_count = db.scalar(
        select(func.count())
        .select_from(DietRecord)
        .where(
            DietRecord.user_id == user.id,
            DietRecord.recorded_date >= start,
            DietRecord.recorded_date <= end,
        )
    ) or 0
    exercise_record_count = db.scalar(
        select(func.count())
        .select_from(ExerciseRecord)
        .where(
            ExerciseRecord.user_id == user.id,
            ExerciseRecord.recorded_date >= start,
            ExerciseRecord.recorded_date <= end,
        )
    ) or 0

    daily = [
        WeeklyDayOut(
            date=day,
            weight_kg=weight_by_date.get(day),
            checked=day in checked_dates,
            intake=intake_by_date.get(day, 0),
            burn=burn_by_date.get(day, 0),
        )
        for day in days
    ]

    weight_values = [row.weight_kg for row in weight_rows]
    weight_start_kg = weight_values[0] if weight_values else None
    weight_end_kg = weight_values[-1] if weight_values else None
    total_intake = sum(intake_by_date.values())
    total_burn = sum(burn_by_date.values())

    return WeeklyReportOut(
        week_start=start,
        week_end=end,
        weight_start_kg=weight_start_kg,
        weight_end_kg=weight_end_kg,
        weight_change_kg=round(weight_end_kg - weight_start_kg, 2)
        if weight_values
        else None,
        checkin_days=len(checked_dates),
        total_intake=total_intake,
        total_burn=total_burn,
        avg_daily_calories=round(total_intake / len(intake_by_date))
        if intake_by_date
        else 0,
        diet_record_count=diet_record_count,
        exercise_record_count=exercise_record_count,
        daily=daily,
    )
