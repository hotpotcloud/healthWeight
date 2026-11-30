"""可复用的业务计算：连续打卡天数、目标进度、成就解锁、每日鼓励语。"""

import logging
import math
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import (
    Achievement,
    CheckIn,
    DietRecord,
    ExerciseRecord,
    User,
    UserAchievement,
    WeightRecord,
)
from .schemas import GoalProgressOut

logger = logging.getLogger(__name__)

# 内置成就定义，与 docs/API.md 第 13 节及「中文枚举显示名」一致。
ACHIEVEMENTS: list[dict] = [
    {
        "code": "first_weight", "title": "启程", "description": "记录第一次体重",
        "emoji": "🌱", "condition_type": "weight_count", "threshold": 1, "sort_order": 10,
    },
    {
        "code": "first_checkin", "title": "第一步", "description": "完成第一次打卡",
        "emoji": "👣", "condition_type": "checkin_count", "threshold": 1, "sort_order": 20,
    },
    {
        "code": "first_diet", "title": "好好吃饭", "description": "记录第一餐饮食",
        "emoji": "🥗", "condition_type": "diet_count", "threshold": 1, "sort_order": 30,
    },
    {
        "code": "first_exercise", "title": "动起来", "description": "记录第一次运动",
        "emoji": "🏃", "condition_type": "exercise_count", "threshold": 1, "sort_order": 40,
    },
    {
        "code": "streak_3", "title": "坚持三天", "description": "连续打卡 3 天",
        "emoji": "🔥", "condition_type": "streak", "threshold": 3, "sort_order": 50,
    },
    {
        "code": "streak_7", "title": "一周不断", "description": "连续打卡 7 天",
        "emoji": "📅", "condition_type": "streak", "threshold": 7, "sort_order": 60,
    },
    {
        "code": "streak_14", "title": "两周达人", "description": "连续打卡 14 天",
        "emoji": "💪", "condition_type": "streak", "threshold": 14, "sort_order": 70,
    },
    {
        "code": "streak_30", "title": "月度冠军", "description": "连续打卡 30 天",
        "emoji": "🏆", "condition_type": "streak", "threshold": 30, "sort_order": 80,
    },
    {
        "code": "lost_1kg", "title": "轻了一公斤", "description": "较起始体重减轻 1 公斤",
        "emoji": "🍃", "condition_type": "lost_weight", "threshold": 1, "sort_order": 90,
    },
    {
        "code": "lost_5kg", "title": "蜕变五公斤", "description": "较起始体重减轻 5 公斤",
        "emoji": "✨", "condition_type": "lost_weight", "threshold": 5, "sort_order": 100,
    },
]

# 固定中文鼓励语，按日期取模轮换：同一天所有用户看到同一句。
_DAILY_TIPS: tuple[str, ...] = (
    "慢慢来，比较快。今天也要好好吃饭 🌿",
    "每一次记录，都是对自己的温柔坚持。",
    "别和别人比，今天的你比昨天更好就够了。",
    "好好喝水、好好睡觉，也是减重的一部分。",
    "一小步也是前进，先完成，再完美。",
    "身体需要耐心，给它一点时间。",
    "今天动一动，心情会跟着亮起来。",
    "不必苛责自己，平衡比极端更长久。",
    "把健康当成习惯，而不是任务。",
)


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


def get_daily_tip(day: date) -> str:
    """按日期取模从固定文案池选一条，保证同一天结果一致。"""
    return _DAILY_TIPS[day.toordinal() % len(_DAILY_TIPS)]


def _estimate_goal_date(
    db: Session,
    user_id: int,
    lost: float,
    remaining: float,
    today: date,
    target_date: date | None,
) -> date | None:
    """按历史日均减重速度估算达成日；数据不足时回退到目标日期。"""
    if remaining <= 0:
        return today
    first = db.scalar(
        select(func.min(WeightRecord.recorded_date)).where(
            WeightRecord.user_id == user_id
        )
    )
    if first is not None and lost > 0:
        elapsed = (today - first).days
        if elapsed > 0:
            speed = lost / elapsed
            eta = math.ceil(remaining / speed)
            return today + timedelta(days=min(eta, 3650))
    return target_date


def compute_goal_progress(db: Session, user: User) -> GoalProgressOut:
    """计算目标进度；数据不足时 percent=0，其余数值字段为 null。"""
    empty = GoalProgressOut(
        percent=0,
        lost_kg=None,
        remaining_kg=None,
        days_left=None,
        estimated_date=None,
    )
    start = user.start_weight_kg
    target = user.target_weight_kg
    latest = get_latest_weight(db, user.id)
    if start is None or target is None or latest is None:
        return empty
    need = float(start) - float(target)
    if need <= 0:
        return empty

    lost = float(start) - latest
    remaining = latest - float(target)
    today = date.today()
    percent = max(0, min(100, math.floor(lost / need * 100)))
    return GoalProgressOut(
        percent=percent,
        lost_kg=round(lost, 2),
        remaining_kg=round(remaining, 2),
        days_left=(user.target_date - today).days if user.target_date else None,
        estimated_date=_estimate_goal_date(
            db, user.id, lost, remaining, today, user.target_date
        ),
    )


def ensure_achievements(db: Session) -> None:
    """不存在则插入 10 个成就定义，旧库升级时也能补齐（幂等）。"""
    existing = set(db.execute(select(Achievement.code)).scalars().all())
    missing = [
        Achievement(**item)
        for item in ACHIEVEMENTS
        if item["code"] not in existing
    ]
    if not missing:
        return
    db.add_all(missing)
    db.commit()


def _achievement_metrics(db: Session, user_id: int) -> dict[str, float]:
    def _count(model) -> int:
        return db.scalar(
            select(func.count())
            .select_from(model)
            .where(model.user_id == user_id)
        ) or 0

    streak, _ = compute_streak(db, user_id)
    user = db.get(User, user_id)
    latest = get_latest_weight(db, user_id)
    lost = 0.0
    if user is not None and user.start_weight_kg is not None and latest is not None:
        lost = float(user.start_weight_kg) - latest
    return {
        "weight_count": _count(WeightRecord),
        "checkin_count": _count(CheckIn),
        "diet_count": _count(DietRecord),
        "exercise_count": _count(ExerciseRecord),
        "streak": streak,
        "lost_weight": lost,
    }


def evaluate_achievements(db: Session, user_id: int) -> None:
    """按 condition_type 判定成就并写入 UserAchievement（幂等）。

    调用方在首次记录体重 / 打卡 / 饮食 / 运动后触发；本函数吞掉所有异常，
    绝不因成就检查失败影响主流程。
    """
    try:
        ensure_achievements(db)
        definitions = db.execute(
            select(Achievement).order_by(
                Achievement.sort_order.asc(), Achievement.id.asc()
            )
        ).scalars().all()
        if not definitions:
            return

        earned_ids = set(
            db.execute(
                select(UserAchievement.achievement_id).where(
                    UserAchievement.user_id == user_id
                )
            ).scalars().all()
        )
        metrics = _achievement_metrics(db, user_id)
        now = datetime.now()
        for item in definitions:
            if item.id in earned_ids:
                continue
            if metrics.get(item.condition_type, 0) >= item.threshold:
                db.add(
                    UserAchievement(
                        user_id=user_id,
                        achievement_id=item.id,
                        earned_at=now,
                    )
                )
                earned_ids.add(item.id)
        db.commit()
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
        logger.exception("成就解锁检查失败：user_id=%s", user_id)
