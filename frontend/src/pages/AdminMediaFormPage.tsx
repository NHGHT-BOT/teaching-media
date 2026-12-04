import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import AdminMediaFilesSection from '../components/AdminMediaFilesSection'
import { useAuth } from '../contexts/AuthContext'
import {
  ApiError,
  apiRequest,
  type AdminGrade,
  type AdminMedia,
  type AdminMediaPayload,
  type AdminSubject,
  type MediaStatus,
} from '../lib/api'

function isValidWebappUrlClient(raw: string, allowedHosts: string[]): string | null {
  const trimmed = raw.trim()
  if (trimmed === '') return null

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return 'รูปแบบลิงก์เว็บแอปไม่ถูกต้อง'
  }

  if (parsed.protocol !== 'https:') {
    return 'ลิงก์เว็บแอปต้องขึ้นต้นด้วย https:// เท่านั้น'
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return 'ลิงก์เว็บแอปไม่อนุญาตให้มีข้อมูลผู้ใช้ใน URL'
  }

  const host = parsed.hostname.toLowerCase()
  const matched = allowedHosts.some((pattern) => {
    const p = pattern.trim().toLowerCase()
    if (p.startsWith('*.')) {
      const suffix = p.slice(1)
      return host.length > suffix.length && host.endsWith(suffix)
    }
    return host === p
  })

  if (!matched) {
    return `โดเมนของลิงก์เว็บแอปไม่อยู่ในรายการที่อนุญาต (${allowedHosts.join(', ')})`
  }
  return null
}

export default function AdminMediaFormPage() {
  const { id } = useParams<{ id: string }>()
  const isEdit = id !== undefined
  const navigate = useNavigate()
  const location = useLocation()
  const { csrfToken, refresh } = useAuth()
  const createdNotice =
    (location.state as { createdNotice?: string } | null)?.createdNotice ?? null
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  const [subjects, setSubjects] = useState<AdminSubject[]>([])
  const [grades, setGrades] = useState<AdminGrade[]>([])
  const [allowedHosts, setAllowedHosts] = useState<string[]>(['*.github.io', 'sites.google.com'])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [gradeIds, setGradeIds] = useState<number[]>([])
  const [summary, setSummary] = useState('')
  const [precautions, setPrecautions] = useState('')
  const [howToUse, setHowToUse] = useState('')
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [webappUrl, setWebappUrl] = useState('')
  const [status, setStatus] = useState<MediaStatus>('draft')

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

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

  const loadData = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const [subRes, gradeRes] = await Promise.all([
        apiRequest<{ items: AdminSubject[] }>('admin/subjects'),
        apiRequest<{ items: AdminGrade[] }>('admin/grades'),
      ])
      setSubjects(subRes.items)
      setGrades(gradeRes.items)

      if (isEdit && id) {
        const mediaRes = await apiRequest<{
          item: AdminMedia
          allowed_webapp_hosts?: string[]
        }>(`admin/media/${id}`)
        const m = mediaRes.item
        if (mediaRes.allowed_webapp_hosts && mediaRes.allowed_webapp_hosts.length > 0) {
          setAllowedHosts(mediaRes.allowed_webapp_hosts)
        }
        setTitle(m.title)
        setSlug(m.slug)
        setSubjectId(String(m.subject_id))
        setGradeIds(m.grade_ids)
        setSummary(m.summary ?? '')
        setPrecautions(m.precautions ?? '')
        setHowToUse(m.how_to_use ?? '')
        setYoutubeUrl(m.youtube_url ?? '')
        setWebappUrl(m.webapp_url ?? '')
        setStatus(m.status)
      } else {
        const listRes = await apiRequest<{ allowed_webapp_hosts?: string[] }>('admin/media')
        if (listRes.allowed_webapp_hosts && listRes.allowed_webapp_hosts.length > 0) {
          setAllowedHosts(listRes.allowed_webapp_hosts)
        }
        const firstActiveSubject = subRes.items.find((s) => s.is_active)
        if (firstActiveSubject) {
          setSubjectId(String(firstActiveSubject.id))
        }
      }
    } catch (err) {
      if (handleAuthError(err)) return
      setLoadError(err instanceof ApiError ? err.message : 'โหลดข้อมูลไม่สำเร็จ กรุณาลองใหม่')
    } finally {
      setLoading(false)
    }
  }, [handleAuthError, id, isEdit])

  useEffect(() => {
    void loadData()
  }, [loadData])

  function toggleGrade(gradeId: number) {
    setGradeIds((prev) =>
      prev.includes(gradeId) ? prev.filter((g) => g !== gradeId) : [...prev, gradeId],
    )
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    setSavedNotice(null)

    const trimmedTitle = title.trim()
    if (trimmedTitle === '' || trimmedTitle.length > 255) {
      setFormError('กรุณากรอกชื่อสื่อ (1–255 ตัวอักษร)')
      return
    }
    const parsedSubjectId = Number(subjectId)
    if (!Number.isInteger(parsedSubjectId) || parsedSubjectId <= 0) {
      setFormError('กรุณาเลือกกลุ่มสาระการเรียนรู้')
      return
    }

    const webappErr = isValidWebappUrlClient(webappUrl, allowedHosts)
    if (webappErr !== null) {
      setFormError(webappErr)
      return
    }

    const payload: AdminMediaPayload = {
      title: trimmedTitle,
      subject_id: parsedSubjectId,
      grade_ids: gradeIds,
      summary: summary.trim() === '' ? null : summary.trim(),
      precautions: precautions.trim() === '' ? null : precautions.trim(),
      how_to_use: howToUse.trim() === '' ? null : howToUse.trim(),
      youtube_url: youtubeUrl.trim() === '' ? null : youtubeUrl.trim(),
      webapp_url: webappUrl.trim() === '' ? null : webappUrl.trim(),
      status,
    }

    const trimmedSlug = slug.trim()
    if (isEdit) {
      payload.slug = trimmedSlug
    } else if (trimmedSlug !== '') {
      payload.slug = trimmedSlug
    }

    setSaving(true)
    try {
      if (isEdit && id) {
        await apiRequest<{ item: AdminMedia }>(`admin/media/${id}`, {
          method: 'PATCH',
          body: payload,
          csrfToken,
        })
        setSavedNotice('บันทึกข้อมูลสื่อเรียบร้อยแล้ว')
      } else {
        const res = await apiRequest<{ item: AdminMedia }>('admin/media', {
          method: 'POST',
          body: payload,
          csrfToken,
        })
        navigate(`/admin/media/${res.item.id}/edit`, {
          replace: true,
          state: { createdNotice: 'สร้างสื่อเรียบร้อยแล้ว สามารถอัปโหลดไฟล์ประกอบต่อได้ด้านล่าง' },
        })
      }
    } catch (err) {
      if (handleAuthError(err)) return
      setFormError(err instanceof ApiError ? err.message : 'บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่')
    } finally {
      setSaving(false)
    }
  }

  const visibleSubjects = subjects.filter((s) => s.is_active || String(s.id) === subjectId)
  const visibleGrades = grades.filter((g) => g.is_active || gradeIds.includes(g.id))
  const canPreviewWebapp =
    webappUrl.trim() !== '' && isValidWebappUrlClient(webappUrl, allowedHosts) === null

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-heading text-[28px] font-bold text-navy sm:text-[32px]">
          {isEdit ? 'แก้ไขสื่อการสอน' : 'เพิ่มสื่อการสอนใหม่'}
        </h1>
        <Link
          to="/admin/media"
          className="inline-flex min-h-[44px] items-center rounded-[10px] border border-border px-4 font-medium text-navy hover:bg-sky-soft"
        >
          กลับหน้ารายการ
        </Link>
      </div>

      {loading ? (
        <p className="mt-6 text-ink-muted">กำลังโหลดข้อมูล...</p>
      ) : loadError ? (
        <div role="alert" className="mt-6 rounded-[16px] border border-danger bg-white p-6">
          <p className="text-danger">{loadError}</p>
        </div>
      ) : (
        <form
          onSubmit={(e) => void onSubmit(e)}
          className="mt-6 space-y-5 rounded-[16px] border border-border bg-white p-6"
        >
          {(savedNotice ?? createdNotice) && (
            <div
              role="status"
              className="rounded-[10px] border border-border bg-sky-soft px-4 py-3 text-navy"
            >
              {savedNotice ?? createdNotice}
            </div>
          )}
          {formError && (
            <div
              role="alert"
              className="rounded-[10px] border border-danger bg-white px-4 py-3 text-danger"
            >
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="media-title" className="block font-medium text-navy">
              ชื่อสื่อ <span className="text-danger">*</span>
            </label>
            <input
              id="media-title"
              type="text"
              required
              maxLength={255}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-[10px] border border-input-border px-3 text-ink"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="media-slug" className="block font-medium text-navy">
                Slug (สำหรับลิงก์ /media/...)
              </label>
              <input
                id="media-slug"
                type="text"
                maxLength={191}
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder={isEdit ? '' : 'เว้นว่างเพื่อให้ระบบสร้างอัตโนมัติ'}
                className="mt-1 min-h-[44px] w-full rounded-[10px] border border-input-border px-3 text-ink"
              />
              <p className="mt-1 text-sm text-ink-muted">
                ใช้ภาษาอังกฤษพิมพ์เล็ก ตัวเลข และขีดกลาง (-)
              </p>
            </div>

            <div>
              <label htmlFor="media-status" className="block font-medium text-navy">
                สถานะสื่อ
              </label>
              <select
                id="media-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as MediaStatus)}
                className="mt-1 min-h-[44px] w-full rounded-[10px] border border-input-border bg-white px-3 text-ink"
              >
                <option value="draft">ฉบับร่าง (ยังไม่เผยแพร่)</option>
                <option value="published">เผยแพร่แล้ว</option>
                <option value="hidden">ซ่อนอยู่</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="media-subject" className="block font-medium text-navy">
              กลุ่มสาระการเรียนรู้ <span className="text-danger">*</span>
            </label>
            <select
              id="media-subject"
              required
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-[10px] border border-input-border bg-white px-3 text-ink"
            >
              <option value="">-- เลือกกลุ่มสาระ --</option>
              {visibleSubjects.map((sub) => (
                <option key={sub.id} value={String(sub.id)}>
                  {sub.name}
                  {sub.is_active ? '' : ' (ปิดใช้งาน)'}
                </option>
              ))}
            </select>
          </div>

          <fieldset>
            <legend className="font-medium text-navy">ระดับชั้นที่เหมาะสม (เลือกได้หลายชั้น)</legend>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {visibleGrades.map((grade) => {
                const checked = gradeIds.includes(grade.id)
                return (
                  <label
                    key={grade.id}
                    className={`flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[10px] border px-3 py-2 ${
                      checked ? 'border-primary bg-sky-soft text-navy' : 'border-border text-ink'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleGrade(grade.id)}
                      className="h-4 w-4 accent-primary"
                    />
                    <span>
                      {grade.short_name} ({grade.name})
                    </span>
                  </label>
                )
              })}
            </div>
          </fieldset>

          <div>
            <label htmlFor="media-summary" className="block font-medium text-navy">
              สาระสำคัญ
            </label>
            <textarea
              id="media-summary"
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-input-border p-3 text-ink"
            />
          </div>

          <div>
            <label htmlFor="media-precautions" className="block font-medium text-navy">
              คำแนะนำก่อนใช้
            </label>
            <textarea
              id="media-precautions"
              rows={3}
              value={precautions}
              onChange={(e) => setPrecautions(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-input-border p-3 text-ink"
            />
          </div>

          <div>
            <label htmlFor="media-howto" className="block font-medium text-navy">
              วิธีใช้
            </label>
            <textarea
              id="media-howto"
              rows={4}
              value={howToUse}
              onChange={(e) => setHowToUse(e.target.value)}
              className="mt-1 w-full rounded-[10px] border border-input-border p-3 text-ink"
            />
          </div>

          <div>
            <label htmlFor="media-youtube" className="block font-medium text-navy">
              ลิงก์วิดีโอ YouTube (ไม่บังคับ)
            </label>
            <input
              id="media-youtube"
              type="url"
              maxLength={500}
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="mt-1 min-h-[44px] w-full rounded-[10px] border border-input-border px-3 text-ink"
            />
          </div>

          <div>
            <label htmlFor="media-webapp" className="block font-medium text-navy">
              ลิงก์เว็บแอป / สื่อออนไลน์ (ไม่บังคับ)
            </label>
            <input
              id="media-webapp"
              type="url"
              maxLength={500}
              value={webappUrl}
              onChange={(e) => setWebappUrl(e.target.value)}
              placeholder="https://example.github.io/my-media/"
              className="mt-1 min-h-[44px] w-full rounded-[10px] border border-input-border px-3 text-ink"
            />
            <p className="mt-1 text-sm text-ink-muted">
              ต้องขึ้นต้นด้วย https:// และอยู่ในโดเมนที่อนุญาต: {allowedHosts.join(', ')}
            </p>
            {canPreviewWebapp && (
              <p className="mt-1 text-sm">
                <a
                  href={webappUrl.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline"
                >
                  ทดสอบเปิดเว็บแอปในแท็บใหม่
                </a>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-[10px] bg-primary px-6 font-medium text-white hover:bg-primary-hover disabled:opacity-60"
            >
              {saving ? 'กำลังบันทึก...' : isEdit ? 'บันทึกการแก้ไข' : 'สร้างสื่อ'}
            </button>
            <Link
              to="/admin/media"
              className="inline-flex min-h-[44px] items-center rounded-[10px] border border-border px-5 font-medium text-ink hover:bg-sky-soft"
            >
              ยกเลิก
            </Link>
          </div>
          {!isEdit && (
            <p className="text-sm text-ink-muted">
              หมายเหตุ: เมื่อกดสร้างสื่อแล้ว ระบบจะพาไปหน้าอัปโหลดไฟล์ประกอบ (ภาพ คู่มือ แผนการสอน และไฟล์สื่อ)
            </p>
          )}
        </form>
      )}
      {!loading && !loadError && isEdit && id && <AdminMediaFilesSection mediaId={Number(id)} />}
    </div>
  )
}
