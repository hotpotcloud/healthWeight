/** 原生 fetch 封装：统一处理 BASE_URL、Bearer token、错误与 204 空响应。 */

export const BASE_URL = '/api'
export const TOKEN_KEY = 'token'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'
export type QueryValue = string | number | boolean | undefined
export type QueryParams = Record<string, QueryValue>

export interface RequestOptions {
  /** 登录接口的 401 是「账号密码错误」，不应触发全局跳转，交给页面用 message.error 展示 */
  skipAuthRedirect?: boolean
}

function buildQueryString(query?: QueryParams): string {
  if (!query) return ''
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query) as [string, QueryValue][]) {
    if (value === undefined) continue
    params.append(key, String(value))
  }
  const search = params.toString()
  return search ? `?${search}` : ''
}

/** 把 FastAPI 的 detail（字符串 / 校验错误数组 / 其它）转成可读文案 */
function extractDetail(payload: unknown): string {
  if (typeof payload === 'string') return payload
  if (Array.isArray(payload)) {
    return payload
      .map((item) => {
        if (item !== null && typeof item === 'object' && 'msg' in item) {
          return String((item as { msg: unknown }).msg)
        }
        return JSON.stringify(item)
      })
      .join('；')
  }
  if (payload !== undefined && payload !== null) return JSON.stringify(payload)
  return ''
}

export async function request<T>(
  method: HttpMethod,
  path: string,
  body?: unknown,
  query?: QueryParams,
  options?: RequestOptions,
): Promise<T> {
  const token = localStorage.getItem(TOKEN_KEY)
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(`${BASE_URL}${path}${buildQueryString(query)}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  if (!response.ok) {
    let detail = `请求失败（HTTP ${response.status}）`
    try {
      const payload = (await response.json()) as { detail?: unknown }
      const parsed = extractDetail(payload.detail)
      if (parsed) detail = parsed
    } catch {
      // 响应体不是 JSON，保留默认错误文案
    }

    if (response.status === 401) {
      localStorage.removeItem(TOKEN_KEY)
      if (!options?.skipAuthRedirect) {
        window.location.href = '/login'
      }
    }
    throw new Error(detail)
  }

  // DELETE 返回 204，或任何空响应体，都视为 undefined 而不是解析报错
  if (response.status === 204) return undefined as T
  const text = await response.text()
  if (!text) return undefined as T
  return JSON.parse(text) as T
}

export const get = <T>(path: string, query?: QueryParams, options?: RequestOptions) =>
  request<T>('GET', path, undefined, query, options)

export const post = <T>(
  path: string,
  body?: unknown,
  query?: QueryParams,
  options?: RequestOptions,
) => request<T>('POST', path, body, query, options)

export const put = <T>(
  path: string,
  body?: unknown,
  query?: QueryParams,
  options?: RequestOptions,
) => request<T>('PUT', path, body, query, options)

export const del = <T>(path: string, query?: QueryParams, options?: RequestOptions) =>
  request<T>('DELETE', path, undefined, query, options)
