/**
 * 与 docs/API.md「REST API 契约 v0.2.0」一一对应的类型定义。
 * 字段名、枚举取值均不得自行扩展。
 */

// ==================== 枚举 ====================

export type Gender = 'unknown' | 'male' | 'female'
export type Role = 'user' | 'admin'
export type Mood = 'great' | 'good' | 'normal' | 'bad'
export type RecipeCategory = 'breakfast' | 'lunch' | 'dinner' | 'snack'
export type ExerciseCategory = 'cardio' | 'strength' | 'stretch'
export type Intensity = 'low' | 'medium' | 'high'

// ==================== 中文映射与下拉选项 ====================

export interface SelectOption<T extends string> {
  label: string
  value: T
}

const toOptions = <T extends string>(labels: Record<T, string>): SelectOption<T>[] =>
  (Object.entries(labels) as [T, string][]).map(([value, label]) => ({ value, label }))

export const RECIPE_CATEGORY_LABEL: Record<RecipeCategory, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  snack: '加餐',
}
export const RECIPE_CATEGORY_OPTIONS = toOptions(RECIPE_CATEGORY_LABEL)

export const EXERCISE_CATEGORY_LABEL: Record<ExerciseCategory, string> = {
  cardio: '有氧',
  strength: '力量',
  stretch: '拉伸',
}
export const EXERCISE_CATEGORY_OPTIONS = toOptions(EXERCISE_CATEGORY_LABEL)

export const INTENSITY_LABEL: Record<Intensity, string> = {
  low: '低强度',
  medium: '中强度',
  high: '高强度',
}
export const INTENSITY_OPTIONS = toOptions(INTENSITY_LABEL)

export const MOOD_LABEL: Record<Mood, string> = {
  great: '很棒',
  good: '不错',
  normal: '一般',
  bad: '低落',
}
export const MOOD_OPTIONS = toOptions(MOOD_LABEL)

export const GENDER_LABEL: Record<Gender, string> = {
  unknown: '未设置',
  male: '男',
  female: '女',
}
export const GENDER_OPTIONS = toOptions(GENDER_LABEL)

export const ROLE_LABEL: Record<Role, string> = {
  user: '普通用户',
  admin: '管理员',
}
export const ROLE_OPTIONS = toOptions(ROLE_LABEL)

// ==================== 通用对象（响应） ====================

export interface UserOut {
  id: number
  openid: string | null
  username: string | null
  nickname: string
  avatar_url: string
  gender: Gender
  height_cm: number | null
  target_weight_kg: number | null
  role: Role
  created_at: string
}

export interface WeightOut {
  id: number
  user_id: number
  weight_kg: number
  recorded_date: string
  note: string
  created_at: string
}

export interface CheckInOut {
  id: number
  user_id: number
  checkin_date: string
  weight_kg: number | null
  mood: Mood
  diet_note: string
  exercise_note: string
  created_at: string
}

/** /admin/checkins 与 /stats/overview 中的打卡记录，额外附带用户昵称 */
export interface AdminCheckInOut extends CheckInOut {
  nickname: string
}

export interface RecipeOut {
  id: number
  title: string
  category: RecipeCategory
  calories: number
  protein_g: number
  carbs_g: number
  fat_g: number
  ingredients: string
  steps: string
  tips: string
  emoji: string
  tags: string
  is_published: boolean
  sort_order: number
  created_at: string
}

export interface ExerciseOut {
  id: number
  title: string
  category: ExerciseCategory
  intensity: Intensity
  duration_min: number
  calories_burned: number
  description: string
  key_points: string
  emoji: string
  is_published: boolean
  created_at: string
}

export interface TokenOut {
  access_token: string
  token_type: string
  user: UserOut
}

export interface HealthOut {
  status: string
  app: string
  version: string
}

export interface TrendItem {
  date: string
  weight_kg: number
}

/** GET /weights/trend 响应（契约中数值字段在无记录时为 null） */
export interface TrendOut {
  items: TrendItem[]
  start_kg: number | null
  latest_kg: number | null
  change_kg: number | null
  target_kg: number | null
}

export interface PlanTodayOut {
  date: string
  user: UserOut
  latest_weight_kg: number | null
  target_weight_kg: number | null
  today_checked: boolean
  streak: number
  recipes: Record<RecipeCategory, RecipeOut | null>
  exercises: ExerciseOut[]
}

export interface StatsOverviewOut {
  user_count: number
  checkin_count: number
  today_checkin_count: number
  weight_record_count: number
  recipe_count: number
  exercise_count: number
  avg_weight_kg: number | null
  recent_checkins: AdminCheckInOut[]
}

// ==================== 列表响应 ====================

export interface UserListOut {
  items: UserOut[]
  total: number
}

export interface WeightListOut {
  items: WeightOut[]
  total: number
}

export interface CheckInListOut {
  items: CheckInOut[]
  total: number
  streak: number
  today_checked: boolean
}

export interface RecipeListOut {
  items: RecipeOut[]
  total: number
}

export interface ExerciseListOut {
  items: ExerciseOut[]
  total: number
}

export interface AdminCheckInListOut {
  items: AdminCheckInOut[]
  total: number
}

// ==================== 请求入参 ====================

export interface WxLoginIn {
  code: string
  nickname?: string
  avatar_url?: string
}

export interface AdminLoginIn {
  username: string
  password: string
}

export interface UserUpdate {
  nickname?: string
  avatar_url?: string
  gender?: Gender
  height_cm?: number
  target_weight_kg?: number
}

export interface WeightCreate {
  weight_kg: number
  recorded_date?: string
  note?: string
}

export interface CheckInCreate {
  checkin_date?: string
  weight_kg?: number
  mood?: Mood
  diet_note?: string
  exercise_note?: string
}

export interface RecipeCreate {
  title: string
  category: RecipeCategory
  calories?: number
  protein_g?: number
  carbs_g?: number
  fat_g?: number
  ingredients?: string
  steps?: string
  tips?: string
  emoji?: string
  tags?: string
  is_published?: boolean
  sort_order?: number
}

/** PUT 请求体字段全部可选，只更新传入字段 */
export interface RecipeUpdate {
  title?: string
  category?: RecipeCategory
  calories?: number
  protein_g?: number
  carbs_g?: number
  fat_g?: number
  ingredients?: string
  steps?: string
  tips?: string
  emoji?: string
  tags?: string
  is_published?: boolean
  sort_order?: number
}

export interface ExerciseCreate {
  title: string
  category: ExerciseCategory
  intensity?: Intensity
  duration_min?: number
  calories_burned?: number
  description?: string
  key_points?: string
  emoji?: string
  is_published?: boolean
}

export interface ExerciseUpdate {
  title?: string
  category?: ExerciseCategory
  intensity?: Intensity
  duration_min?: number
  calories_burned?: number
  description?: string
  key_points?: string
  emoji?: string
  is_published?: boolean
}

// ==================== 查询参数 ====================

export type PageQuery = {
  skip?: number
  limit?: number
}

export type ListUsersQuery = PageQuery & {
  keyword?: string
}

export type ListWeightsQuery = {
  limit?: number
}

export type WeightTrendQuery = {
  days?: number
}

export type ListCheckinsQuery = {
  limit?: number
}

export type AdminListCheckinsQuery = PageQuery & {
  user_id?: number
}

export type ListRecipesQuery = PageQuery & {
  category?: RecipeCategory
  keyword?: string
  published_only?: boolean
}

export type ListExercisesQuery = PageQuery & {
  category?: ExerciseCategory
  intensity?: Intensity
  keyword?: string
  published_only?: boolean
}
