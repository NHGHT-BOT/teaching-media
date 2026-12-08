export type AdminRole = 'super_admin' | 'admin'

export type AdminUser = {
  id: number
  username: string
  full_name: string
  role: AdminRole
}

export type AdminManagedUser = {
  id: number
  username: string
  full_name: string
  role: AdminRole
  is_active: boolean
  last_login_at: string | null
  created_at: string
}

export type AuthSession = {
  user: AdminUser
  csrf_token: string
}

export type GradeStage = 'primary' | 'secondary'

export type PublicSubject = {
  id: number
  name: string
  description: string | null
  sort_order: number
}

export type PublicGrade = {
  id: number
  name: string
  short_name: string
  stage: GradeStage
  sort_order: number
}

export type PublicMediaGrade = {
  id: number
  name: string
  short_name: string
  stage: GradeStage
}

export type PublicMediaItem = {
  id: number
  slug: string
  title: string
  summary: string | null
  subject_id: number
  subject_name: string
  grades: PublicMediaGrade[]
  cover_image_id: number | null
  has_webapp: boolean
  created_at: string
  updated_at: string
}

export type PaginationMeta = {
  page: number
  per_page: number
  total: number
  total_pages: number
}

export type PublicMediaListResponse = {
  items: PublicMediaItem[]
  pagination: PaginationMeta
}

export type AdminSubject = {
  id: number
  name: string
  description: string | null
  sort_order: number
  is_active: boolean
  media_count: number
}

export type AdminGrade = {
  id: number
  name: string
  short_name: string
  stage: GradeStage
  sort_order: number
  is_active: boolean
  media_count: number
}

export type MediaStatus = 'draft' | 'published' | 'hidden'

export type AdminMediaGrade = {
  id: number
  name: string
  short_name: string
  stage: GradeStage
}

export type AdminMedia = {
  id: number
  subject_id: number
  subject_name: string
  title: string
  slug: string
  summary: string | null
  precautions: string | null
  how_to_use: string | null
  youtube_url: string | null
  webapp_url: string | null
  status: MediaStatus
  grade_ids: number[]
  grades: AdminMediaGrade[]
  file_count: number
  created_by: number | null
  created_at: string
  updated_at: string
}

export type MediaFileKind = 'image' | 'manual' | 'lesson_plan' | 'material'

export type AdminMediaFile = {
  id: number
  media_id: number
  kind: MediaFileKind
  original_name: string
  mime_type: string
  size_bytes: number
  sort_order: number
  is_active: boolean
  created_at: string
}

export type UploadLimits = {
  max_image_bytes: number
  max_file_bytes: number
  allowed_extensions_by_kind: Record<MediaFileKind, string[]>
}

export type AdminMediaPayload = {
  subject_id: number
  title: string
  slug?: string | null
  summary?: string | null
  precautions?: string | null
  how_to_use?: string | null
  youtube_url?: string | null
  webapp_url?: string | null
  status?: MediaStatus
  grade_ids: number[]
}

export class ApiError extends Error {
  status: number
  retryAfter?: number

  constructor(status: number, message: string, retryAfter?: number) {
    super(message)
    this.status = status
    this.retryAfter = retryAfter
  }
}

export function apiUrl(path: string): string {
  return `${import.meta.env.BASE_URL}api/${path.replace(/^\/+/, '')}`
}

export function brandUrl(file: string): string {
  return `${import.meta.env.BASE_URL}brand/${file.replace(/^\/+/, '')}`
}

type Options = {
  method?: string
  body?: unknown
  csrfToken?: string | null
  signal?: AbortSignal
}

export async function apiRequest<T>(path: string, options: Options = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData
  if (options.body !== undefined && !isForm) headers['Content-Type'] = 'application/json'
  if (options.csrfToken) headers['X-CSRF-Token'] = options.csrfToken

  const res = await fetch(apiUrl(path), {
    method: options.method ?? 'GET',
    headers,
    credentials: 'same-origin',
    body:
      options.body === undefined
        ? undefined
        : isForm
          ? (options.body as FormData)
          : JSON.stringify(options.body),
    signal: options.signal,
  })

  let data: unknown = null
  try {
    data = await res.json()
  } catch {
    data = null
  }

  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง'
    const retry = Number(res.headers.get('Retry-After'))
    throw new ApiError(res.status, message, Number.isFinite(retry) && retry > 0 ? retry : undefined)
  }
  return data as T
}
