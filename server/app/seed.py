"""数据库初始化与示例数据。

运行：在 server/ 目录下执行 `python -m app.seed`，可重复执行（幂等）。
v0.2.0：始终确保 10 个成就定义存在，并为演示用户补充目标设置与近 5 天
饮食 / 运动记录，使首页能量卡与周报在旧库升级后也有真实数据。
"""

from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import get_settings
from .database import SessionLocal, init_db
from .models import CheckIn, DietRecord, Exercise, ExerciseRecord, Recipe, User, WeightRecord
from .security import hash_password
from .services import ensure_achievements

settings = get_settings()


def ensure_admin() -> None:
    """确保配置中的管理员账号存在。应用启动时自动调用。"""
    with SessionLocal() as db:
        exists = db.scalar(
            select(func.count())
            .select_from(User)
            .where(User.username == settings.admin_username)
        )
        if exists:
            return
        db.add(
            User(
                username=settings.admin_username,
                password_hash=hash_password(settings.admin_password),
                nickname="运营管理员",
                role="admin",
            )
        )
        db.commit()


RECIPES: list[dict] = [
    {
        "title": "燕麦鸡蛋牛奶碗", "category": "breakfast", "calories": 350,
        "protein_g": 20.0, "carbs_g": 42.0, "fat_g": 11.0,
        "ingredients": "即食燕麦 40g\n鸡蛋 1 个\n低脂牛奶 200ml\n蓝莓 一小把",
        "steps": "1. 燕麦用热牛奶泡开\n2. 鸡蛋水煮 8 分钟切块\n3. 铺上蓝莓即可",
        "tips": "避免加糖，可用少量肉桂粉提味", "emoji": "🥣", "tags": "高纤维,饱腹",
        "sort_order": 10,
    },
    {
        "title": "全麦鸡胸三明治", "category": "breakfast", "calories": 380,
        "protein_g": 30.0, "carbs_g": 38.0, "fat_g": 10.0,
        "ingredients": "全麦面包 2 片\n鸡胸肉 80g\n生菜 2 片\n番茄 2 片",
        "steps": "1. 鸡胸肉煎熟切片\n2. 与蔬菜一起夹入面包",
        "tips": "用不粘锅少油煎，酱料选芥末而非沙拉酱", "emoji": "🥪", "tags": "高蛋白",
        "sort_order": 20,
    },
    {
        "title": "鸡胸肉藜麦沙拉", "category": "lunch", "calories": 420,
        "protein_g": 35.0, "carbs_g": 40.0, "fat_g": 12.0,
        "ingredients": "鸡胸肉 120g\n藜麦 50g\n生菜 适量\n小番茄 6 颗\n橄榄油 5g",
        "steps": "1. 藜麦煮熟放凉\n2. 鸡胸肉煎熟切块\n3. 全部拌匀，淋橄榄油与柠檬汁",
        "tips": "藜麦可提前一次煮好冷藏，节省备餐时间", "emoji": "🥗", "tags": "高蛋白,低GI",
        "sort_order": 10,
    },
    {
        "title": "清蒸鱼配糙米饭", "category": "lunch", "calories": 450,
        "protein_g": 32.0, "carbs_g": 50.0, "fat_g": 9.0,
        "ingredients": "鲈鱼 150g\n糙米饭 100g\n西兰花 100g\n姜丝 少许",
        "steps": "1. 鱼身铺姜丝蒸 8 分钟\n2. 西兰花焯水\n3. 配糙米饭装盘",
        "tips": "蒸鱼豉油少量即可，控制钠摄入", "emoji": "🐟", "tags": "低脂,优质蛋白",
        "sort_order": 20,
    },
    {
        "title": "番茄豆腐虾仁汤", "category": "dinner", "calories": 280,
        "protein_g": 26.0, "carbs_g": 14.0, "fat_g": 8.0,
        "ingredients": "虾仁 100g\n嫩豆腐 150g\n番茄 1 个\n青菜 适量",
        "steps": "1. 番茄炒出汁加水煮开\n2. 下豆腐与虾仁煮 5 分钟\n3. 放青菜、少盐调味",
        "tips": "晚餐建议睡前 3 小时吃完，汤品饱腹且热量低", "emoji": "🍲", "tags": "低卡,高蛋白",
        "sort_order": 10,
    },
    {
        "title": "香菇鸡胸蔬菜炒", "category": "dinner", "calories": 330,
        "protein_g": 30.0, "carbs_g": 18.0, "fat_g": 12.0,
        "ingredients": "鸡胸肉 100g\n香菇 5 朵\n彩椒 半个\n西兰花 100g",
        "steps": "1. 鸡胸肉切片用少量生抽腌 10 分钟\n2. 所有食材大火快炒 5 分钟",
        "tips": "用不粘锅可将用油量控制在 5g 以内", "emoji": "🍳", "tags": "低卡,快手",
        "sort_order": 20,
    },
    {
        "title": "无糖希腊酸奶加坚果", "category": "snack", "calories": 160,
        "protein_g": 12.0, "carbs_g": 10.0, "fat_g": 8.0,
        "ingredients": "无糖希腊酸奶 150g\n原味杏仁 10g",
        "steps": "酸奶倒入碗中，撒上杏仁即可",
        "tips": "下午 3-4 点加餐可避免晚餐过量", "emoji": "🥛", "tags": "高蛋白,控糖",
        "sort_order": 10,
    },
    {
        "title": "小番茄与黄瓜条", "category": "snack", "calories": 60,
        "protein_g": 2.0, "carbs_g": 12.0, "fat_g": 0.5,
        "ingredients": "小番茄 10 颗\n黄瓜 半根",
        "steps": "洗净切条，直接食用",
        "tips": "最低热量的加餐选择，适合嘴馋时", "emoji": "🍅", "tags": "低卡,蔬果",
        "sort_order": 20,
    },
]

EXERCISES: list[dict] = [
    {
        "title": "快走", "category": "cardio", "intensity": "low",
        "duration_min": 30, "calories_burned": 150,
        "description": "低冲击有氧，适合减重初期与体重基数较大的人群。",
        "key_points": "保持每分钟 100-120 步\n微微出汗、能说话但不能唱歌\n饭后 1 小时进行",
        "emoji": "🚶",
    },
    {
        "title": "原地开合跳", "category": "cardio", "intensity": "medium",
        "duration_min": 10, "calories_burned": 100,
        "description": "无需器械的全身性有氧，可分组完成。",
        "key_points": "30 秒一组，组间休息 30 秒\n落地时屈膝缓冲\n膝关节不适者改为原地踏步",
        "emoji": "🤸",
    },
    {
        "title": "徒手深蹲", "category": "strength", "intensity": "medium",
        "duration_min": 15, "calories_burned": 120,
        "description": "强化下肢大肌群，提升基础代谢。",
        "key_points": "15 次一组，共 3 组\n膝盖方向与脚尖一致\n下蹲至大腿与地面平行",
        "emoji": "🦵",
    },
    {
        "title": "平板支撑", "category": "strength", "intensity": "low",
        "duration_min": 8, "calories_burned": 40,
        "description": "核心稳定性训练，改善体态。",
        "key_points": "30 秒一组，共 4 组\n收紧腹部不要塌腰\n保持均匀呼吸",
        "emoji": "🧘",
    },
    {
        "title": "全身拉伸放松", "category": "stretch", "intensity": "low",
        "duration_min": 12, "calories_burned": 30,
        "description": "运动后放松，缓解肌肉酸痛。",
        "key_points": "每个动作保持 20-30 秒\n不要弹震式拉伸\n重点放松大腿、髋部与肩背",
        "emoji": "🙆",
    },
    {
        "title": "跳绳（间歇）", "category": "cardio", "intensity": "high",
        "duration_min": 15, "calories_burned": 200,
        "description": "高效率燃脂，适合有一定运动基础的用户。",
        "key_points": "1 分钟跳 + 30 秒休息，循环 10 组\n前脚掌轻落地\n体重基数大者慎选，保护膝踝",
        "emoji": "🪢",
    },
]

# v0.2.0：演示用户近 5 天的饮食 / 运动示例（每天 3 条饮食 + 1 条运动）
DEMO_DIET_SAMPLES: list[tuple[str, str, int]] = [
    ("breakfast", "燕麦牛奶碗", 350),
    ("lunch", "鸡胸肉藜麦沙拉", 420),
    ("dinner", "番茄豆腐虾仁汤", 280),
]
DEMO_EXERCISE_SAMPLE: tuple[str, int, int] = ("快走", 30, 150)


def ensure_demo_v02_data(db: Session) -> None:
    """为演示用户补齐 v0.2.0 目标设置与近 5 天记录（幂等，不产生重复行）。"""
    demo = db.execute(
        select(User).where(User.openid == "mock_demo_user_1")
    ).scalar_one_or_none()
    if demo is None:
        return

    today = date.today()
    if demo.start_weight_kg is None:
        demo.start_weight_kg = 68.0
    if demo.target_date is None:
        demo.target_date = today + timedelta(days=90)
    if demo.daily_calorie_goal is None:
        demo.daily_calorie_goal = 1500
    if not demo.avatar_emoji:
        demo.avatar_emoji = "🌿"
    db.flush()

    days = [today - timedelta(days=offset) for offset in range(4, -1, -1)]
    existing_diet = {
        (row[0], row[1])
        for row in db.execute(
            select(DietRecord.recorded_date, DietRecord.food_name).where(
                DietRecord.user_id == demo.id,
                DietRecord.recorded_date >= days[0],
                DietRecord.recorded_date <= today,
            )
        ).all()
    }
    existing_exercise = {
        (row[0], row[1])
        for row in db.execute(
            select(ExerciseRecord.recorded_date, ExerciseRecord.exercise_name).where(
                ExerciseRecord.user_id == demo.id,
                ExerciseRecord.recorded_date >= days[0],
                ExerciseRecord.recorded_date <= today,
            )
        ).all()
    }

    added = 0
    for day in days:
        for meal_type, food_name, calories in DEMO_DIET_SAMPLES:
            if (day, food_name) in existing_diet:
                continue
            db.add(
                DietRecord(
                    user_id=demo.id,
                    meal_type=meal_type,
                    food_name=food_name,
                    calories=calories,
                    recorded_date=day,
                    note="",
                )
            )
            added += 1
        exercise_name, duration_min, calories_burned = DEMO_EXERCISE_SAMPLE
        if (day, exercise_name) not in existing_exercise:
            db.add(
                ExerciseRecord(
                    user_id=demo.id,
                    exercise_name=exercise_name,
                    duration_min=duration_min,
                    calories_burned=calories_burned,
                    recorded_date=day,
                    note="",
                )
            )
            added += 1
    if added:
        print(f"[seed] 补充演示用户饮食 / 运动记录 {added} 条（近 5 天）。")


def seed_demo_data() -> None:
    """写入示例内容。已有食谱数据时跳过内容写入，但成就定义与
    演示用户 v0.2.0 数据始终确保存在，整体保持幂等。"""
    with SessionLocal() as db:
        ensure_achievements(db)

        if db.scalar(select(func.count()).select_from(Recipe)):
            print("[seed] 已存在示例数据，跳过内容写入。")
        else:
            for item in RECIPES:
                db.add(Recipe(**item))
            for item in EXERCISES:
                db.add(Exercise(**item))

            demo = User(
                openid="mock_demo_user_1",
                nickname="小美",
                gender="female",
                height_cm=165.0,
                start_weight_kg=68.0,
                target_weight_kg=55.0,
                target_date=date.today() + timedelta(days=90),
                daily_calorie_goal=1500,
                avatar_emoji="🌿",
                role="user",
            )
            db.add(demo)
            db.flush()

            today = date.today()
            weights = [63.8, 63.6, 63.5, 63.1, 62.9, 62.5]
            for index, value in enumerate(weights):
                db.add(
                    WeightRecord(
                        user_id=demo.id,
                        weight_kg=value,
                        recorded_date=today - timedelta(days=(len(weights) - 1 - index) * 2),
                        note="晨起空腹" if index % 2 == 0 else "",
                    )
                )
            for offset in range(4, -1, -1):
                db.add(
                    CheckIn(
                        user_id=demo.id,
                        checkin_date=today - timedelta(days=offset),
                        weight_kg=round(63.1 - (4 - offset) * 0.15, 1),
                        mood="good" if offset % 2 == 0 else "normal",
                        diet_note="按食谱吃了三餐，饮水 2000ml",
                        exercise_note="快走 30 分钟",
                    )
                )
            print("[seed] 示例数据写入完成：8 条食谱、6 条运动、1 位演示用户及其体重/打卡记录。")

        ensure_demo_v02_data(db)
        db.commit()


def main() -> None:
    init_db()
    ensure_admin()
    seed_demo_data()
    print(f"[seed] 完成。管理员：{settings.admin_username} / {settings.admin_password}")


if __name__ == "__main__":
    main()
