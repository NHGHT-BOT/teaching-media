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

export type PublicMediaImage = {
  id: number
  original_name: string
  mime_type: string
  size_bytes: number
  sort_order: number
}

export type PublicDownloadableFileKind = 'manual' | 'lesson_plan' | 'material'

export type PublicMediaDownloadFile = {
  id: number
  kind: PublicDownloadableFileKind
  original_name: string
  mime_type: string
  size_bytes: number
  sort_order: number
}

export type PublicMediaDetail = {
  id: number
  slug: string
  title: string
  summary: string | null
  precautions: string | null
  how_to_use: string | null
  youtube_url: string | null
  youtube_video_id: string | null
  webapp_url: string | null
  subject_id: number
  subject_name: string
  grades: PublicMediaGrade[]
  images: PublicMediaImage[]
  files: PublicMediaDownloadFile[]
  created_at: string
  updated_at: string
}

export type PublicMediaDetailResponse = {
  item: PublicMediaDetail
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

export type DownloadRequestPayload = {
  media_id: number
  file_id: number
  downloader_name: string
  school_name: string
  interested_subject_id: number
  grade_ids: number[]
  consent: boolean
}

export type DownloadTokenResponse = {
  token: string
  download_url: string
  expires_in: number
}

export type AdminStatsFilters = {
  from: string | null
  to: string | null
}

export type AdminStatsSummary = {
  total_daily_unique_visits: number
  unique_visitors_in_range: number
  today_unique_visitors: number
  total_views: number
  total_downloads: number
  total_schools: number
  total_media: number
  published_media: number
}

export type AdminDailyVisit = {
  date: string
  unique_visitors: number
}

export type AdminMediaStat = {
  id: number
  title: string
  slug: string
  status: MediaStatus
  subject_id: number
  subject_name: string
  view_count: number
  download_count: number
}

export type AdminSchoolStat = {
  school_name: string
  download_count: number
}

export type AdminGradeStat = {
  id: number
  name: string
  short_name: string
  stage: GradeStage
  download_count: number
}

export type AdminSubjectStat = {
  id: number
  name: string
  download_count: number
}

export type AdminStatsResponse = {
  filters: AdminStatsFilters
  summary: AdminStatsSummary
  daily_visits: AdminDailyVisit[]
  media_stats: AdminMediaStat[]
  by_school: AdminSchoolStat[]
  by_grade: AdminGradeStat[]
  by_subject: AdminSubjectStat[]
}

export type AdminDownloadGrade = {
  id: number
  name: string
  short_name: string
  stage: GradeStage
}

export type AdminDownloadItem = {
  id: number
  media_id: number
  media_title: string
  media_slug: string
  media_subject_name: string
  file_id: number
  file_name: string
  file_kind: PublicDownloadableFileKind | string
  downloader_name: string
  school_name: string
  interested_subject_id: number
  interested_subject_name: string
  grades: AdminDownloadGrade[]
  consent_version: string
  created_at: string
}

export type AdminDownloadListResponse = {
  items: AdminDownloadItem[]
  pagination: PaginationMeta
}

export class ApiError extends Error {
  status: number
  retryAfter?: number
  fieldErrors?: Record<string, string>

  constructor(
    status: number,
    message: string,
    retryAfter?: number,
    fieldErrors?: Record<string, string>,
  ) {
    super(message)
    this.status = status
    this.retryAfter = retryAfter
    this.fieldErrors = fieldErrors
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
    let fieldErrors: Record<string, string> | undefined
    if (
      data &&
      typeof data === 'object' &&
      'field_errors' in data &&
      data.field_errors &&
      typeof data.field_errors === 'object' &&
      !Array.isArray(data.field_errors)
    ) {
      const parsed: Record<string, string> = {}
      for (const [key, val] of Object.entries(data.field_errors as Record<string, unknown>)) {
        if (typeof val === 'string' && val.trim() !== '') {
          parsed[key] = val
        }
      }
      if (Object.keys(parsed).length > 0) {
        fieldErrors = parsed
      }
    }
    const retry = Number(res.headers.get('Retry-After'))
    throw new ApiError(
      res.status,
      message,
      Number.isFinite(retry) && retry > 0 ? retry : undefined,
      fieldErrors,
    )
  }
  return data as T
}

const inflightMediaDetail = new Map<string, Promise<PublicMediaDetailResponse>>()

/**
 * ดึงรายละเอียดสื่อตาม slug พร้อมรวมคำขอที่กำลังวิ่งอยู่สำหรับ slug เดียวกัน
 * เพื่อป้องกัน React StrictMode ยิง GET ซ้ำสองครั้งและนับยอดเปิดดูเบิ้ล
 */
export function fetchPublicMediaBySlug(slug: string): Promise<PublicMediaDetailResponse> {
  const key = slug.trim().toLowerCase()
  const existing = inflightMediaDetail.get(key)
  if (existing) {
    return existing
  }
  const promise = apiRequest<PublicMediaDetailResponse>(
    `media/${encodeURIComponent(slug)}`,
  ).finally(() => {
    inflightMediaDetail.delete(key)
  })
  inflightMediaDetail.set(key, promise)
  return promise
}

const VISIT_STORAGE_KEY = 'tm_visit_date'
let recordedVisitDate: string | null = null

function todayLocalDateString(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * บันทึกผู้เข้าชมเว็บไซต์รายวันผ่าน POST /api/visits (ทำครั้งเดียวต่อวันในเซสชัน)
 */
export function recordPublicVisit(): void {
  const today = todayLocalDateString()
  if (recordedVisitDate === today) {
    return
  }
  try {
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(VISIT_STORAGE_KEY) === today) {
      recordedVisitDate = today
      return
    }
  } catch {
    // ละเว้นกรณีเบราว์เซอร์บล็อก storage
  }

  recordedVisitDate = today
  void apiRequest<{ ok: boolean }>('visits', { method: 'POST' })
    .then(() => {
      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem(VISIT_STORAGE_KEY, today)
        }
      } catch {
        // ละเว้นกรณีเบราว์เซอร์บล็อก storage
      }
    })
    .catch(() => {
      // ไม่แสดงข้อผิดพลาดรบกวนผู้ใช้หากบันทึกสถิติไม่สำเร็จ
      recordedVisitDate = null
    })
}

let cachedPublicSubjects: Promise<PublicSubject[]> | null = null
let cachedPublicGrades: Promise<PublicGrade[]> | null = null

export function fetchPublicSubjects(): Promise<PublicSubject[]> {
  if (!cachedPublicSubjects) {
    cachedPublicSubjects = apiRequest<{ items: PublicSubject[] }>('subjects')
      .then((res) => res.items)
      .catch((err) => {
        cachedPublicSubjects = null
        throw err
      })
  }
  return cachedPublicSubjects
}

export function fetchPublicGrades(): Promise<PublicGrade[]> {
  if (!cachedPublicGrades) {
    cachedPublicGrades = apiRequest<{ items: PublicGrade[] }>('grades')
      .then((res) => res.items)
      .catch((err) => {
        cachedPublicGrades = null
        throw err
      })
  }
  return cachedPublicGrades
}

export function requestDownloadToken(
  payload: DownloadRequestPayload,
): Promise<DownloadTokenResponse> {
  return apiRequest<DownloadTokenResponse>('downloads', {
    method: 'POST',
    body: payload,
  })
}

export function fetchAdminStats(
  params?: { from?: string; to?: string },
  signal?: AbortSignal,
): Promise<AdminStatsResponse> {
  const qs = new URLSearchParams()
  if (params?.from) qs.set('from', params.from)
  if (params?.to) qs.set('to', params.to)
  const query = qs.toString()
  return apiRequest<AdminStatsResponse>(query === '' ? 'admin/stats' : `admin/stats?${query}`, {
    signal,
  })
}

export function fetchAdminDownloads(
  params?: { from?: string; to?: string; page?: number; per_page?: number },
  signal?: AbortSignal,
): Promise<AdminDownloadListResponse> {
  const qs = new URLSearchParams()
  if (params?.from) qs.set('from', params.from)
  if (params?.to) qs.set('to', params.to)
  if (params?.page && params.page > 1) qs.set('page', String(params.page))
  if (params?.per_page) qs.set('per_page', String(params.per_page))
  const query = qs.toString()
  return apiRequest<AdminDownloadListResponse>(
    query === '' ? 'admin/downloads' : `admin/downloads?${query}`,
    { signal },
  )
}

function parseContentDispositionFilename(headerValue: string | null): string | null {
  if (!headerValue) return null
  const utf8Match = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(headerValue)
  if (utf8Match?.[1]) {
    try {
      const decoded = decodeURIComponent(utf8Match[1].trim())
      if (decoded !== '') return decoded
    } catch {
      // ละเว้นหาก decode ไม่สำเร็จ แล้วไปลองอ่าน filename ปกติ
    }
  }
  const asciiMatch = /filename\s*=\s*"([^"]+)"/i.exec(headerValue)
  if (asciiMatch?.[1] && asciiMatch[1].trim() !== '') {
    return asciiMatch[1].trim()
  }
  return null
}

export async function exportAdminDownloadsCsv(params?: {
  from?: string
  to?: string
}): Promise<void> {
  const qs = new URLSearchParams()
  if (params?.from) qs.set('from', params.from)
  if (params?.to) qs.set('to', params.to)
  const query = qs.toString()
  const url = apiUrl(query === '' ? 'admin/downloads.csv' : `admin/downloads.csv?${query}`)

  const res = await fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'text/csv, application/json' },
  })

  if (!res.ok) {
    let message = 'ส่งออกไฟล์ CSV ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
    try {
      const data: unknown = await res.json()
      if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string') {
        message = data.error
      }
    } catch {
      // ใช้ข้อความผิดพลาดเริ่มต้นหากตอบกลับไม่ใช่ JSON
    }
    throw new ApiError(res.status, message)
  }

  const blob = await res.blob()
  const filename =
    parseContentDispositionFilename(res.headers.get('Content-Disposition')) ??
    `downloads-${todayLocalDateString()}.csv`
  const blobUrl = URL.createObjectURL(blob)
  try {
    const anchor = document.createElement('a')
    anchor.href = blobUrl
    anchor.download = filename
    anchor.style.display = 'none'
    document.body.appendChild(anchor)
    anchor.click()
    document.body.removeChild(anchor)
  } finally {
    URL.revokeObjectURL(blobUrl)
  }
}
