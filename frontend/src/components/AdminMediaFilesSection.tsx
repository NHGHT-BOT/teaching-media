import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  ApiError,
  apiRequest,
  apiUrl,
  type AdminMediaFile,
  type MediaFileKind,
  type UploadLimits,
} from '../lib/api'

const KIND_INFO: { kind: MediaFileKind; title: string; hint?: string }[] = [
  { kind: 'image', title: 'ภาพประกอบ' },
  { kind: 'manual', title: 'คู่มือการใช้สื่อ' },
  { kind: 'lesson_plan', title: 'แผนการจัดการเรียนรู้' },
  {
    kind: 'material',
    title: 'ไฟล์สื่อการสอน',
    hint: 'รองรับไฟล์ .html สำหรับให้ดาวน์โหลดเท่านั้น (ระบบจะไม่แสดงผลหรือฝังไฟล์ .html บนเว็บไซต์)',
  },
]

function formatSize(bytes: number): string {
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function mbLabel(bytes: number): string {
  return `${Number((bytes / 1048576).toFixed(1))} MB`
}

type Props = { mediaId: number }

export default function AdminMediaFilesSection({ mediaId }: Props) {
  const { csrfToken, refresh } = useAuth()
  const [files, setFiles] = useState<AdminMediaFile[]>([])
  const [limits, setLimits] = useState<UploadLimits | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sortDraft, setSortDraft] = useState<Record<number, string>>({})

  const handleAuth = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        void refresh()
        return true
      }
      return false
    },
    [refresh],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await apiRequest<{ items: AdminMediaFile[]; upload_limits: UploadLimits }>(
        `admin/media/${mediaId}/files`,
      )
      setFiles(res.items)
      setLimits(res.upload_limits)
    } catch (err) {
      if (handleAuth(err)) return
      setLoadError(err instanceof ApiError ? err.message : 'โหลดรายการไฟล์ไม่สำเร็จ')
    } finally {
      setLoading(false)
    }
  }, [handleAuth, mediaId])

  useEffect(() => {
    void load()
  }, [load])

  async function upload(kind: MediaFileKind, list: FileList | null) {
    if (!list || list.length === 0 || !limits) return
    setNotice(null)
    setError(null)
    setBusy(`upload-${kind}`)
    const allowed = limits.allowed_extensions_by_kind[kind]
    const maxBytes = kind === 'image' ? limits.max_image_bytes : limits.max_file_bytes
    let ok = 0
    const problems: string[] = []
    for (const file of Array.from(list)) {
      const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : ''
      if (!allowed.includes(ext)) {
        problems.push(`${file.name}: นามสกุลไม่รองรับในหมวดนี้`)
        continue
      }
      if (file.size > maxBytes) {
        problems.push(`${file.name}: ขนาดเกิน ${mbLabel(maxBytes)}`)
        continue
      }
      const form = new FormData()
      form.append('kind', kind)
      form.append('file', file)
      try {
        await apiRequest(`admin/media/${mediaId}/files`, { method: 'POST', body: form, csrfToken })
        ok += 1
      } catch (err) {
        if (handleAuth(err)) {
          setBusy(null)
          return
        }
        problems.push(`${file.name}: ${err instanceof ApiError ? err.message : 'อัปโหลดไม่สำเร็จ'}`)
      }
    }
    if (ok > 0) setNotice(`อัปโหลดสำเร็จ ${ok} ไฟล์`)
    if (problems.length > 0) setError(problems.join('\n'))
    setBusy(null)
    await load()
  }

  async function patch(file: AdminMediaFile, body: { sort_order?: number; is_active?: boolean }) {
    setNotice(null)
    setError(null)
    setBusy(`file-${file.id}`)
    try {
      await apiRequest(`admin/media/${mediaId}/files/${file.id}`, {
        method: 'PATCH',
        body,
        csrfToken,
      })
      setNotice('บันทึกการเปลี่ยนแปลงไฟล์เรียบร้อยแล้ว')
      setSortDraft((prev) => {
        const next = { ...prev }
        delete next[file.id]
        return next
      })
      await load()
    } catch (err) {
      if (handleAuth(err)) return
      setError(err instanceof ApiError ? err.message : 'บันทึกไม่สำเร็จ')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="mt-8 rounded-[16px] border border-border bg-white p-6" aria-labelledby="files-heading">
      <h2 id="files-heading" className="font-heading text-[24px] font-bold text-navy">
        ไฟล์ประกอบของสื่อ
      </h2>
      <p className="mt-1 text-ink-muted">
        อัปโหลดภาพประกอบ คู่มือ แผนการสอน และไฟล์สื่อ (วิดีโอใช้ลิงก์ YouTube) การ &quot;ลบ&quot; คือการซ่อนไฟล์
      </p>

      {notice && (
        <div role="status" className="mt-4 rounded-[10px] border border-border bg-sky-soft px-4 py-3 text-navy">
          {notice}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="mt-4 whitespace-pre-line rounded-[10px] border border-danger bg-white px-4 py-3 text-danger"
        >
          {error}
        </div>
      )}

      {loading ? (
        <p className="mt-4 text-ink-muted">กำลังโหลดรายการไฟล์...</p>
      ) : loadError || !limits ? (
        <p role="alert" className="mt-4 text-danger">
          {loadError ?? 'โหลดข้อมูลไม่สำเร็จ'}
        </p>
      ) : (
        KIND_INFO.map(({ kind, title, hint }) => {
          const rows = files.filter((f) => f.kind === kind)
          const allowed = limits.allowed_extensions_by_kind[kind]
          const maxBytes = kind === 'image' ? limits.max_image_bytes : limits.max_file_bytes
          const inputId = `upload-${kind}`
          return (
            <div key={kind} className="mt-6 border-t border-border pt-5">
              <h3 className="font-heading text-[20px] font-bold text-navy">{title}</h3>
              <p className="mt-1 text-sm text-ink-muted">
                ชนิดที่รับ: {allowed.map((e) => `.${e}`).join(' ')} · ไม่เกิน {mbLabel(maxBytes)} ต่อไฟล์
              </p>
              {hint && <p className="mt-1 text-sm text-ink-muted">{hint}</p>}

              <div className="mt-3">
                <label htmlFor={inputId} className="block text-sm font-medium text-navy">
                  เลือกไฟล์ ({title})
                </label>
                <input
                  id={inputId}
                  type="file"
                  multiple
                  disabled={busy !== null}
                  accept={allowed.map((e) => `.${e}`).join(',')}
                  onChange={(e) => {
                    const input = e.currentTarget
                    void upload(kind, input.files).then(() => {
                      input.value = ''
                    })
                  }}
                  className="mt-1 block min-h-[44px] w-full rounded-[10px] border border-input-border bg-white p-2 text-ink"
                />
                {busy === `upload-${kind}` && <p className="mt-1 text-sm text-ink-muted">กำลังอัปโหลด...</p>}
              </div>

              {rows.length === 0 ? (
                <p className="mt-3 text-ink-muted">ยังไม่มีไฟล์ในหมวดนี้</p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {rows.map((file) => (
                    <li
                      key={file.id}
                      className={`flex flex-wrap items-center gap-3 rounded-[14px] border border-border p-3 ${
                        file.is_active ? '' : 'opacity-70'
                      }`}
                    >
                      {kind === 'image' && (
                        <img
                          src={apiUrl(`admin/media/${mediaId}/files/${file.id}/preview`)}
                          alt={file.original_name}
                          className="h-16 w-24 rounded-[10px] border border-border object-contain"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="break-all font-medium text-ink">{file.original_name}</p>
                        <p className="text-sm text-ink-muted">
                          {formatSize(file.size_bytes)} · {file.mime_type}
                          {!file.is_active && (
                            <span className="ml-2 rounded-full border border-border px-2 py-0.5 text-ink-muted">
                              ซ่อนอยู่
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-end gap-2">
                        <div>
                          <label htmlFor={`sort-${file.id}`} className="block text-sm text-navy">
                            ลำดับ
                          </label>
                          <input
                            id={`sort-${file.id}`}
                            type="number"
                            min={-99999}
                            max={99999}
                            value={sortDraft[file.id] ?? String(file.sort_order)}
                            onChange={(e) => setSortDraft((p) => ({ ...p, [file.id]: e.target.value }))}
                            className="min-h-[44px] w-24 rounded-[10px] border border-input-border px-2 text-ink"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={busy !== null || sortDraft[file.id] === undefined}
                          onClick={() => {
                            const n = Number(sortDraft[file.id])
                            if (!Number.isInteger(n) || n < -99999 || n > 99999) {
                              setError('ลำดับต้องเป็นจำนวนเต็มระหว่าง -99999 ถึง 99999')
                              return
                            }
                            void patch(file, { sort_order: n })
                          }}
                          className="min-h-[44px] rounded-[10px] border border-primary px-4 font-medium text-primary hover:bg-sky-soft disabled:opacity-60"
                        >
                          บันทึกลำดับ
                        </button>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() => void patch(file, { is_active: !file.is_active })}
                          className="min-h-[44px] rounded-[10px] border border-input-border px-4 font-medium text-ink hover:bg-sky-soft disabled:opacity-60"
                        >
                          {file.is_active ? 'ซ่อนไฟล์' : 'เปิดใช้งาน'}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })
      )}
    </section>
  )
}
