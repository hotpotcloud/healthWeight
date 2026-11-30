/** docs/API.md 中全部接口的声明；路径与参数严格按契约。 */

import { del, get, post, put } from './client'
import type {
  AdminCheckInListOut,
  AdminListCheckinsQuery,
  AdminLoginIn,
  CheckInCreate,
  CheckInListOut,
  CheckInOut,
  ExerciseCreate,
  ExerciseListOut,
  ExerciseOut,
  ExerciseUpdate,
  HealthOut,
  ListCheckinsQuery,
  ListExercisesQuery,
  ListRecipesQuery,
  ListUsersQuery,
  ListWeightsQuery,
  PlanTodayOut,
  RecipeCreate,
  RecipeListOut,
  RecipeOut,
  RecipeUpdate,
  StatsOverviewOut,
  TokenOut,
  TrendOut,
  UserListOut,
  UserOut,
  UserUpdate,
  WeightCreate,
  WeightListOut,
  WeightOut,
  WeightTrendQuery,
  WxLoginIn,
} from '../types'

// ---- 系统 ----
export const health = () => get<HealthOut>('/health')

// ---- 认证 ----
export const wxLogin = (payload: WxLoginIn) => post<TokenOut>('/auth/wx-login', payload)
export const adminLogin = (payload: AdminLoginIn) =>
  post<TokenOut>('/auth/admin-login', payload, undefined, { skipAuthRedirect: true })
export const getMe = () => get<UserOut>('/auth/me')

// ---- 用户 ----
export const updateMe = (payload: UserUpdate) => put<UserOut>('/users/me', payload)
export const listUsers = (query?: ListUsersQuery) => get<UserListOut>('/users', query)

// ---- 体重记录 ----
export const listWeights = (query?: ListWeightsQuery) => get<WeightListOut>('/weights', query)
export const weightTrend = (query?: WeightTrendQuery) =>
  get<TrendOut>('/weights/trend', query)
export const upsertWeight = (payload: WeightCreate) => post<WeightOut>('/weights', payload)
export const deleteWeight = (id: number) => del<void>(`/weights/${id}`)

// ---- 打卡 ----
export const listCheckins = (query?: ListCheckinsQuery) =>
  get<CheckInListOut>('/checkins', query)
export const upsertCheckin = (payload: CheckInCreate) =>
  post<CheckInOut>('/checkins', payload)
export const deleteCheckin = (id: number) => del<void>(`/checkins/${id}`)
export const adminListCheckins = (query?: AdminListCheckinsQuery) =>
  get<AdminCheckInListOut>('/admin/checkins', query)

// ---- 食谱 ----
export const listRecipes = (query?: ListRecipesQuery) =>
  get<RecipeListOut>('/recipes', query)
export const getRecipe = (id: number) => get<RecipeOut>(`/recipes/${id}`)
export const createRecipe = (payload: RecipeCreate) => post<RecipeOut>('/recipes', payload)
export const updateRecipe = (id: number, payload: RecipeUpdate) =>
  put<RecipeOut>(`/recipes/${id}`, payload)
export const deleteRecipe = (id: number) => del<void>(`/recipes/${id}`)

// ---- 运动建议 ----
export const listExercises = (query?: ListExercisesQuery) =>
  get<ExerciseListOut>('/exercises', query)
export const getExercise = (id: number) => get<ExerciseOut>(`/exercises/${id}`)
export const createExercise = (payload: ExerciseCreate) =>
  post<ExerciseOut>('/exercises', payload)
export const updateExercise = (id: number, payload: ExerciseUpdate) =>
  put<ExerciseOut>(`/exercises/${id}`, payload)
export const deleteExercise = (id: number) => del<void>(`/exercises/${id}`)

// ---- 首页聚合与统计 ----
export const planToday = () => get<PlanTodayOut>('/plans/today')
export const statsOverview = () => get<StatsOverviewOut>('/stats/overview')
