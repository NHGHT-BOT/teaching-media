import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import {
  ApiError,
  apiRequest,
  type AdminMedia,
  type AdminSubject,
  type MediaStatus,
} from '../lib/api'

const STATUS_LABEL: Record<MediaStatus, string> = {
  draft: 'ฉบับร่าง',
  published: 'เผยแพร่แล้ว',
  hidden: 'ซ่อนอยู่',
}

const STATUS_BADGE: Record<MediaStatus, string> = {
  draft: 'bg-sky-soft text-navy',
  published: 'bg-primary text-white',
  hidden: 'border border-border bg-white text-ink-muted',
}

function safeHttpsUrl(raw: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed.toLowerCase().startsWith('https://')) {
    return null
  }
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'https:' ? parsed.toString() : null
  } catch {
    return null
  }
}

export default function AdminMediaPage() {
  const { csrfToken, refresh } = useAuth()
  const [items, setItems] = useState<AdminMedia[]>([])
  const [subjects, setSubjects] = useState<AdminSubject[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | MediaStatus>('')
  const [subjectFilter, setSubjectFilter] = useState('')

  const [togglingId, setTogglingId] = useState<number | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const handleAuthError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        void refresh()
        return true
      }
      return false
    },
    [refresh],
  )

  const loadSubjects = useCallback(async () => {
    try {
      const res = await apiRequest<{ items: AdminSubject[] }>('admin/subjects')
      setSubjects(res.items)
    } catch (err) {
      handleAuthError(err)
    }
  }, [handleAuthError])

  const loadMedia = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const params = new URLSearchParams()
      if (statusFilter !== '') params.set('status', statusFilter)
      if (subjectFilter !== '') params.set('subject_id', subjectFilter)
      if (search.trim() !== '') params.set('q', search.trim())
      const qs = params.toString()
      const res = await apiRequest<{ items: AdminMedia[] }>(
        qs === '' ? 'admin/media' : `admin/media?${qs}`,
      )
      setItems(res.items)
    } catch (err) {
      if (handleAuthError(err)) return
      setLoadError(err instanceof ApiError ? err.message : 'โหลดรายการสื่อไม่สำเร็จ กรุณาลองใหม่')
    } finally {
      setLoading(false)
    }
  }, [handleAuthError, search, statusFilter, subjectFilter])

  useEffect(() => {
    void loadSubjects()
  }, [loadSubjects])

  useEffect(() => {
    void loadMedia()
  }, [loadMedia])

  async function onChangeStatus(item: AdminMedia, nextStatus: MediaStatus) {
    setActionError(null)
    setNotice(null)
    setTogglingId(item.id)
    try {
      const res = await apiRequest<{ item: AdminMedia }>(`admin/media/${item.id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
        csrfToken,
      })
      setItems((prev) => prev.map((row) => (row.id === item.id ? res.item : row)))
      setNotice(`เปลี่ยนสถานะ "${item.title}" เป็น ${STATUS_LABEL[nextStatus]} เรียบร้อยแล้ว`)
    } catch (err) {
      if (handleAuthError(err)) return
      setActionError(err instanceof ApiError ? err.message : 'เปลี่ยนสถานะไม่สำเร็จ')
    } finally {
      setTogglingId(null)
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-[28px] font-bold text-navy sm:text-[32px]">
            จัดการสื่อการสอน
          </h1>
          <p className="mt-1 text-ink-muted">
            สร้าง แก้ไข เผยแพร่ และซ่อนสื่อการสอนในคลัง ({items.length} รายการ)
          </p>
        </div>
        <Link
          to="/admin/media/new"
          className="inline-flex min-h-[44px] items-center rounded-[10px] bg-primary px-5 font-medium text-white hover:bg-primary-hover"
        >
          เพิ่มสื่อใหม่
        </Link>
      </div>

      {notice && (
        <div
          role="status"
          className="mt-4 rounded-[10px] border border-border bg-sky-soft px-4 py-3 text-navy"
        >
          {notice}
        </div>
      )}
      {actionError && (
        <div
          role="alert"
          className="mt-4 rounded-[10px] border border-danger bg-white px-4 py-3 text-danger"
        >
          {actionError}
        </div>
      )}

      <div className="mt-6 grid gap-3 rounded-[16px] border border-border bg-white p-4 sm:grid-cols-3">
        <div>
          <label htmlFor="media-search" className="block text-sm font-medium text-navy">
            ค้นหาชื่อสื่อหรือ Slug
          </label>
          <input
            id="media-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="พิมพ์คำค้น..."
            className="mt-1 min-h-[44px] w-full rounded-[10px] border border-input-border px-3 text-ink"
          />
        </div>
        <div>
          <label htmlFor="media-status-filter" className="block text-sm font-medium text-navy">
            สถานะ
          </label>
          <select
            id="media-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as '' | MediaStatus)}
            className="mt-1 min-h-[44px] w-full rounded-[10px] border border-input-border bg-white px-3 text-ink"
          >
            <option value="">ทั้งหมด</option>
            <option value="draft">ฉบับร่าง</option>
            <option value="published">เผยแพร่แล้ว</option>
            <option value="hidden">ซ่อนอยู่</option>
          </select>
        </div>
        <div>
          <label htmlFor="media-subject-filter" className="block text-sm font-medium text-navy">
            กลุ่มสาระ
          </label>
          <select
            id="media-subject-filter"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-[10px] border border-input-border bg-white px-3 text-ink"
          >
            <option value="">ทั้งหมด</option>
            {subjects.map((sub) => (
              <option key={sub.id} value={String(sub.id)}>
                {sub.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <p className="mt-6 text-ink-muted">กำลังโหลดรายการสื่อ...</p>
      ) : loadError ? (
        <div role="alert" className="mt-6 rounded-[16px] border border-danger bg-white p-6">
          <p className="text-danger">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadMedia()}
            className="mt-3 min-h-[44px] rounded-[10px] border border-primary px-4 font-medium text-primary hover:bg-sky-soft"
          >
            ลองโหลดใหม่
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="mt-6 rounded-[16px] border border-border bg-white p-6 text-ink-muted">
          ไม่พบสื่อการสอนตามเงื่อนไขที่เลือก
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {items.map((item) => (
            <article
              key={item.id}
              className="rounded-[16px] border border-border bg-white p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-block rounded-full px-3 py-0.5 text-sm font-medium ${STATUS_BADGE[item.status]}`}
                    >
                      {STATUS_LABEL[item.status]}
                    </span>
                    <span className="rounded-full bg-sky-soft px-3 py-0.5 text-sm text-navy">
                      {item.subject_name}
                    </span>
                    {item.grades.map((grade) => (
                      <span
                        key={grade.id}
                        className="rounded-full border border-border px-2.5 py-0.5 text-sm text-ink-muted"
                      >
                        {grade.short_name}
                      </span>
                    ))}
                  </div>
                  <h2 className="mt-2 font-heading text-[20px] font-bold text-navy">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    Slug: <code className="rounded bg-sky-soft px-1.5 py-0.5">{item.slug}</code>
                    {' · '}
                    อัปเดตล่าสุด {item.updated_at}
                    {' · '}
                    ไฟล์ประกอบ {item.file_count} ไฟล์
                  </p>
                  {item.webapp_url && (() => {
                    const safeUrl = safeHttpsUrl(item.webapp_url)
                    return (
                      <p className="mt-1 text-sm text-ink-muted">
                        เว็บแอป:{' '}
                        {safeUrl ? (
                          <a
                            href={safeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary underline break-all"
                          >
                            {item.webapp_url}
                          </a>
                        ) : (
                          <span className="break-all">{item.webapp_url}</span>
                        )}
                      </p>
                    )
                  })()}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/admin/media/${item.id}/edit`}
                    className="inline-flex min-h-[44px] items-center rounded-[10px] border border-primary px-4 font-medium text-primary hover:bg-sky-soft"
                  >
                    แก้ไข
                  </Link>
                  {item.status !== 'published' && (
                    <button
                      type="button"
                      disabled={togglingId === item.id}
                      onClick={() => void onChangeStatus(item, 'published')}
                      className="min-h-[44px] rounded-[10px] bg-primary px-4 font-medium text-white hover:bg-primary-hover disabled:opacity-60"
                    >
                      เผยแพร่
                    </button>
                  )}
                  {item.status !== 'hidden' && (
                    <button
                      type="button"
                      disabled={togglingId === item.id}
                      onClick={() => void onChangeStatus(item, 'hidden')}
                      className="min-h-[44px] rounded-[10px] border border-input-border px-4 font-medium text-ink hover:bg-sky-soft disabled:opacity-60"
                    >
                      ซ่อน
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
