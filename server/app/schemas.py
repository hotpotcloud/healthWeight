"""Pydantic 请求 / 响应模型，与 docs/API.md 一一对应。"""

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

# ---- 枚举 ----
Gender = Literal["unknown", "male", "female"]
Mood = Literal["great", "good", "normal", "bad"]
RecipeCategory = Literal["breakfast", "lunch", "dinner", "snack"]
ExerciseCategory = Literal["cardio", "strength", "stretch"]
Intensity = Literal["low", "medium", "high"]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---- 用户与认证 ----
class UserOut(ORMModel):
    id: int
    openid: str | None
    username: str | None
    nickname: str
    avatar_url: str
    gender: str
    height_cm: float | None
    target_weight_kg: float | None
    role: str
    created_at: datetime


class WxLoginIn(BaseModel):
    code: str = Field(min_length=1, max_length=128)
    nickname: str | None = Field(default=None, max_length=64)
    avatar_url: str | None = Field(default=None, max_length=255)


class AdminLoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class UserUpdate(BaseModel):
    nickname: str | None = Field(default=None, max_length=64)
    avatar_url: str | None = Field(default=None, max_length=255)
    gender: Gender | None = None
    height_cm: float | None = Field(default=None, gt=0, lt=300)
    target_weight_kg: float | None = Field(default=None, gt=0, lt=400)


class UserListOut(BaseModel):
    items: list[UserOut]
    total: int


# ---- 体重 ----
class WeightCreate(BaseModel):
    weight_kg: float = Field(gt=20, lt=400)
    recorded_date: date | None = None
    note: str | None = Field(default=None, max_length=500)


class WeightOut(ORMModel):
    id: int
    user_id: int
    weight_kg: float
    recorded_date: date
    note: str
    created_at: datetime


class WeightListOut(BaseModel):
    items: list[WeightOut]
    total: int


class TrendItem(BaseModel):
    date: date
    weight_kg: float


class TrendOut(BaseModel):
    items: list[TrendItem]
    start_kg: float | None
    latest_kg: float | None
    change_kg: float | None
    target_kg: float | None


# ---- 打卡 ----
class CheckInCreate(BaseModel):
    checkin_date: date | None = None
    weight_kg: float | None = Field(default=None, gt=20, lt=400)
    mood: Mood = "normal"
    diet_note: str | None = Field(default=None, max_length=500)
    exercise_note: str | None = Field(default=None, max_length=500)


class CheckInOut(ORMModel):
    id: int
    user_id: int
    checkin_date: date
    weight_kg: float | None
    mood: str
    diet_note: str
    exercise_note: str
    created_at: datetime


class AdminCheckInOut(CheckInOut):
    nickname: str


class CheckInListOut(BaseModel):
    items: list[CheckInOut]
    total: int
    streak: int
    today_checked: bool


class AdminCheckInListOut(BaseModel):
    items: list[AdminCheckInOut]
    total: int


# ---- 食谱 ----
class RecipeCreate(BaseModel):
    title: str = Field(min_length=1, max_length=128)
    category: RecipeCategory
    calories: int = Field(default=0, ge=0, le=10000)
    protein_g: float = Field(default=0.0, ge=0)
    carbs_g: float = Field(default=0.0, ge=0)
    fat_g: float = Field(default=0.0, ge=0)
    ingredients: str = ""
    steps: str = ""
    tips: str = ""
    emoji: str = Field(default="🍽️", max_length=16)
    tags: str = Field(default="", max_length=255)
    is_published: bool = True
    sort_order: int = 0


class RecipeUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=128)
    category: RecipeCategory | None = None
    calories: int | None = Field(default=None, ge=0, le=10000)
    protein_g: float | None = Field(default=None, ge=0)
    carbs_g: float | None = Field(default=None, ge=0)
    fat_g: float | None = Field(default=None, ge=0)
    ingredients: str | None = None
    steps: str | None = None
    tips: str | None = None
    emoji: str | None = Field(default=None, max_length=16)
    tags: str | None = Field(default=None, max_length=255)
    is_published: bool | None = None
    sort_order: int | None = None


class RecipeOut(ORMModel):
    id: int
    title: str
    category: str
    calories: int
    protein_g: float
    carbs_g: float
    fat_g: float
    ingredients: str
    steps: str
    tips: str
    emoji: str
    tags: str
    is_published: bool
    sort_order: int
    created_at: datetime


class RecipeListOut(BaseModel):
    items: list[RecipeOut]
    total: int


# ---- 运动 ----
class ExerciseCreate(BaseModel):
    title: str = Field(min_length=1, max_length=128)
    category: ExerciseCategory
    intensity: Intensity = "low"
    duration_min: int = Field(default=0, ge=0, le=1440)
    calories_burned: int = Field(default=0, ge=0, le=10000)
    description: str = ""
    key_points: str = ""
    emoji: str = Field(default="🏃", max_length=16)
    is_published: bool = True


class ExerciseUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=128)
    category: ExerciseCategory | None = None
    intensity: Intensity | None = None
    duration_min: int | None = Field(default=None, ge=0, le=1440)
    calories_burned: int | None = Field(default=None, ge=0, le=10000)
    description: str | None = None
    key_points: str | None = None
    emoji: str | None = Field(default=None, max_length=16)
    is_published: bool | None = None


class ExerciseOut(ORMModel):
    id: int
    title: str
    category: str
    intensity: str
    duration_min: int
    calories_burned: int
    description: str
    key_points: str
    emoji: str
    is_published: bool
    created_at: datetime


class ExerciseListOut(BaseModel):
    items: list[ExerciseOut]
    total: int


# ---- 首页聚合与统计 ----
class PlanTodayOut(BaseModel):
    date: date
    user: UserOut
    latest_weight_kg: float | None
    target_weight_kg: float | None
    today_checked: bool
    streak: int
    recipes: dict[str, RecipeOut | None]
    exercises: list[ExerciseOut]


class StatsOverviewOut(BaseModel):
    user_count: int
    checkin_count: int
    today_checkin_count: int
    weight_record_count: int
    recipe_count: int
    exercise_count: int
    avg_weight_kg: float | None
    recent_checkins: list[AdminCheckInOut]
