import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import {
  ApiError,
  exportAdminDownloadsCsv,
  fetchAdminDownloads,
  fetchAdminStats,
  type AdminDownloadListResponse,
  type AdminStatsResponse,
  type MediaStatus,
} from '../lib/api'
import { formatNumber, formatThaiDate, formatThaiDateTime } from '../lib/format'

const PER_PAGE = 20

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

const FILE_KIND_LABEL: Record<string, string> = {
  material: 'ไฟล์สื่อ',
  manual: 'คู่มือ',
  lesson_plan: 'แผนการสอน',
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function formatLocalDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function daysAgoIso(daysBack: number): string {
  const d = new Date()
  d.setDate(d.getDate() - daysBack)
  return formatLocalDate(d)
}

function percentWidth(value: number, max: number): string {
  if (max <= 0 || value <= 0) return '0%'
  const pct = Math.max(4, Math.min(100, Math.round((value / max) * 100)))
  return `${pct}%`
}

export default function AdminHomePage() {
  const { user, refresh } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const rawFrom = searchParams.get('from')?.trim() ?? ''
  const rawTo = searchParams.get('to')?.trim() ?? ''
  const activeFrom = isIsoDate(rawFrom) ? rawFrom : ''
  const activeTo = isIsoDate(rawTo) ? rawTo : ''
  const rawPage = Number(searchParams.get('page') ?? '1')
  const activePage = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1

  const [draftFrom, setDraftFrom] = useState(activeFrom)
  const [draftTo, setDraftTo] = useState(activeTo)
  const [filterError, setFilterError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  const [stats, setStats] = useState<AdminStatsResponse | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState<string | null>(null)

  const [downloads, setDownloads] = useState<AdminDownloadListResponse | null>(null)
  const [downloadsLoading, setDownloadsLoading] = useState(true)
  const [downloadsError, setDownloadsError] = useState<string | null>(null)

  const [exportingCsv, setExportingCsv] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  useEffect(() => {
    setDraftFrom(activeFrom)
    setDraftTo(activeTo)
    setFilterError(null)
  }, [activeFrom, activeTo])

  const handleAuthError = useCallback(
    (err: unknown): boolean => {
      if (err instanceof ApiError && err.status === 401) {
        void refresh()
        return true
      }
      return false
    },
    [refresh],
  )

  useEffect(() => {
    const controller = new AbortController()
    setStatsLoading(true)
    setStatsError(null)
    fetchAdminStats(
      {
        from: activeFrom || undefined,
        to: activeTo || undefined,
      },
      controller.signal,
    )
      .then((res) => {
        setStats(res)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (handleAuthError(err)) return
        setStatsError(
          err instanceof ApiError ? err.message : 'โหลดข้อมูลสถิติไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setStatsLoading(false)
        }
      })
    return () => controller.abort()
  }, [activeFrom, activeTo, reloadNonce, handleAuthError])

  useEffect(() => {
    const controller = new AbortController()
    setDownloadsLoading(true)
    setDownloadsError(null)
    fetchAdminDownloads(
      {
        from: activeFrom || undefined,
        to: activeTo || undefined,
        page: activePage,
        per_page: PER_PAGE,
      },
      controller.signal,
    )
      .then((res) => {
        setDownloads(res)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (handleAuthError(err)) return
        setDownloadsError(
          err instanceof ApiError
            ? err.message
            : 'โหลดตารางผู้ดาวน์โหลดไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDownloadsLoading(false)
        }
      })
    return () => controller.abort()
  }, [activeFrom, activeTo, activePage, reloadNonce, handleAuthError])

  const applyRange = useCallback(
    (nextFrom: string, nextTo: string) => {
      if (nextFrom && nextTo && nextFrom > nextTo) {
        setFilterError('วันที่เริ่มต้นต้องไม่มากกว่าวันที่สิ้นสุด')
        return
      }
      setFilterError(null)
      setExportError(null)
      const next = new URLSearchParams()
      if (nextFrom) next.set('from', nextFrom)
      if (nextTo) next.set('to', nextTo)
      setSearchParams(next)
    },
    [setSearchParams],
  )

  function onSubmitFilter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    applyRange(draftFrom.trim(), draftTo.trim())
  }

  function onSelectPage(nextPage: number) {
    const next = new URLSearchParams()
    if (activeFrom) next.set('from', activeFrom)
    if (activeTo) next.set('to', activeTo)
    if (nextPage > 1) next.set('page', String(nextPage))
    setSearchParams(next)
  }

  async function onExportCsv() {
    setExportError(null)
    setExportingCsv(true)
    try {
      await exportAdminDownloadsCsv({
        from: activeFrom || undefined,
        to: activeTo || undefined,
      })
    } catch (err) {
      if (handleAuthError(err)) return
      setExportError(
        err instanceof ApiError ? err.message : 'ส่งออกไฟล์ CSV ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
      )
    } finally {
      setExportingCsv(false)
    }
  }

  const activeRangeLabel = useMemo(() => {
    if (activeFrom && activeTo) {
      return `ช่วงวันที่ ${formatThaiDate(activeFrom)} ถึง ${formatThaiDate(activeTo)}`
    }
    if (activeFrom) {
      return `ตั้งแต่วันที่ ${formatThaiDate(activeFrom)} เป็นต้นไป`
    }
    if (activeTo) {
      return `จนถึงวันที่ ${formatThaiDate(activeTo)}`
    }
    return 'ข้อมูลทั้งหมดตั้งแต่เริ่มใช้งาน'
  }, [activeFrom, activeTo])

  const todayIso = formatLocalDate(new Date())
  const last7Iso = daysAgoIso(6)
  const last30Iso = daysAgoIso(29)

  const maxDailyVisitors = useMemo(() => {
    if (!stats || stats.daily_visits.length === 0) return 0
    return Math.max(...stats.daily_visits.map((d) => d.unique_visitors))
  }, [stats])

  const maxMediaViews = useMemo(() => {
    if (!stats || stats.media_stats.length === 0) return 0
    return Math.max(...stats.media_stats.map((m) => m.view_count))
  }, [stats])

  const maxMediaDownloads = useMemo(() => {
    if (!stats || stats.media_stats.length === 0) return 0
    return Math.max(...stats.media_stats.map((m) => m.download_count))
  }, [stats])

  const maxSchoolDownloads = useMemo(() => {
    if (!stats || stats.by_school.length === 0) return 0
    return Math.max(...stats.by_school.map((s) => s.download_count))
  }, [stats])

  const maxGradeDownloads = useMemo(() => {
    if (!stats || stats.by_grade.length === 0) return 0
    return Math.max(...stats.by_grade.map((g) => g.download_count))
  }, [stats])

  const maxSubjectDownloads = useMemo(() => {
    if (!stats || stats.by_subject.length === 0) return 0
    return Math.max(...stats.by_subject.map((s) => s.download_count))
  }, [stats])

  const mediaTotals = useMemo(() => {
    if (!stats) return { views: 0, downloads: 0 }
    return stats.media_stats.reduce(
      (acc, item) => ({
        views: acc.views + item.view_count,
        downloads: acc.downloads + item.download_count,
      }),
      { views: 0, downloads: 0 },
    )
  }, [stats])

  const presetButtonClass = (isSelected: boolean) =>
    `inline-flex min-h-[44px] items-center rounded-[10px] border px-4 font-medium transition-colors ${
      isSelected
        ? 'border-primary bg-primary text-white'
        : 'border-border bg-white text-navy hover:border-primary hover:bg-sky-soft'
    }`

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-[28px] font-bold text-navy sm:text-[36px]">
            แดชบอร์ดสถิติการใช้งาน
          </h1>
          <p className="mt-1 text-ink-muted">
            สวัสดี <strong className="text-navy">{user?.full_name}</strong> · {activeRangeLabel}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            disabled={statsLoading || downloadsLoading}
            className="inline-flex min-h-[44px] items-center rounded-[10px] border border-primary bg-white px-4 font-medium text-primary hover:bg-sky-soft disabled:opacity-60"
          >
            รีเฟรชข้อมูล
          </button>
          <button
            type="button"
            onClick={() => void onExportCsv()}
            disabled={exportingCsv}
            className="inline-flex min-h-[44px] items-center rounded-[10px] bg-primary px-5 font-medium text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {exportingCsv ? 'กำลังส่งออก CSV...' : 'ส่งออก CSV'}
          </button>
        </div>
      </div>

      {exportError && (
        <div
          role="alert"
          className="rounded-[10px] border border-danger bg-white px-4 py-3 text-danger"
        >
          {exportError}
        </div>
      )}

      {/* แผงกรองช่วงวันที่ */}
      <form
        onSubmit={onSubmitFilter}
        aria-label="กรองช่วงวันที่สถิติ"
        className="rounded-[16px] border border-border bg-white p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-[20px] font-semibold text-navy">กรองตามช่วงวันที่</h2>
          <div className="flex flex-wrap gap-2" role="group" aria-label="ช่วงวันที่ลัด">
            <button
              type="button"
              onClick={() => applyRange('', '')}
              className={presetButtonClass(activeFrom === '' && activeTo === '')}
            >
              ทั้งหมด
            </button>
            <button
              type="button"
              onClick={() => applyRange(todayIso, todayIso)}
              className={presetButtonClass(activeFrom === todayIso && activeTo === todayIso)}
            >
              วันนี้
            </button>
            <button
              type="button"
              onClick={() => applyRange(last7Iso, todayIso)}
              className={presetButtonClass(activeFrom === last7Iso && activeTo === todayIso)}
            >
              7 วันล่าสุด
            </button>
            <button
              type="button"
              onClick={() => applyRange(last30Iso, todayIso)}
              className={presetButtonClass(activeFrom === last30Iso && activeTo === todayIso)}
            >
              30 วันล่าสุด
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto] lg:items-end">
          <div>
            <label htmlFor="stats-from" className="block font-medium text-navy">
              ตั้งแต่วันที่
            </label>
            <input
              id="stats-from"
              type="date"
              value={draftFrom}
              onChange={(e) => setDraftFrom(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-[10px] border border-input-border bg-white px-3 text-ink"
            />
          </div>
          <div>
            <label htmlFor="stats-to" className="block font-medium text-navy">
              ถึงวันที่
            </label>
            <input
              id="stats-to"
              type="date"
              value={draftTo}
              onChange={(e) => setDraftTo(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-[10px] border border-input-border bg-white px-3 text-ink"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] rounded-[10px] bg-primary px-5 font-medium text-white hover:bg-primary-hover"
          >
            กรองข้อมูล
          </button>
          {(activeFrom !== '' || activeTo !== '') && (
            <button
              type="button"
              onClick={() => applyRange('', '')}
              className="min-h-[44px] rounded-[10px] border border-border bg-white px-4 font-medium text-navy hover:border-primary hover:bg-sky-soft"
            >
              ล้างตัวกรอง
            </button>
          )}
        </div>

        {filterError && (
          <p role="alert" className="mt-3 text-danger">
            {filterError}
          </p>
        )}
      </form>

      {/* สถานะโหลดหรือผิดพลาดของสถิติ */}
      {statsError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-[16px] border border-danger bg-white p-5 text-danger"
        >
          <span>{statsError}</span>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="min-h-[44px] rounded-[10px] border border-primary bg-white px-4 font-medium text-primary hover:bg-sky-soft"
          >
            ลองใหม่
          </button>
        </div>
      )}

      {statsLoading && !stats && (
        <div
          role="status"
          className="rounded-[16px] border border-border bg-white p-6 text-ink-muted"
        >
          กำลังโหลดข้อมูลสถิติแดชบอร์ด...
        </div>
      )}

      {stats && (
        <>
          {/* การ์ดตัวเลขสรุป 4 ใบ */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-[16px] border border-border bg-white p-5">
              <p className="font-medium text-ink-muted">ผู้เข้าชมไม่ซ้ำรายวัน</p>
              <p className="mt-2 font-heading text-[32px] font-bold text-navy">
                {formatNumber(stats.summary.total_daily_unique_visits)}
                <span className="ml-1.5 font-body text-base font-normal text-ink-muted">
                  คน-วัน
                </span>
              </p>
              <p className="mt-2 text-ink-muted">
                วันนี้ {formatNumber(stats.summary.today_unique_visitors)} คน · ไม่ซ้ำรวม{' '}
                {formatNumber(stats.summary.unique_visitors_in_range)} คน
              </p>
            </div>

            <div className="rounded-[16px] border border-border bg-white p-5">
              <p className="font-medium text-ink-muted">ยอดเปิดดูสื่อ</p>
              <p className="mt-2 font-heading text-[32px] font-bold text-navy">
                {formatNumber(stats.summary.total_views)}
                <span className="ml-1.5 font-body text-base font-normal text-ink-muted">ครั้ง</span>
              </p>
              <p className="mt-2 text-ink-muted">รวมยอดเข้าชมหน้าสื่อในช่วงที่เลือก</p>
            </div>

            <div className="rounded-[16px] border border-border bg-white p-5">
              <p className="font-medium text-ink-muted">ยอดดาวน์โหลดไฟล์</p>
              <p className="mt-2 font-heading text-[32px] font-bold text-primary">
                {formatNumber(stats.summary.total_downloads)}
                <span className="ml-1.5 font-body text-base font-normal text-ink-muted">ครั้ง</span>
              </p>
              <p className="mt-2 text-ink-muted">รวมคู่มือ แผนการสอน และไฟล์สื่อ</p>
            </div>

            <div className="rounded-[16px] border border-border bg-white p-5">
              <p className="font-medium text-ink-muted">สถานศึกษาที่ดาวน์โหลด</p>
              <p className="mt-2 font-heading text-[32px] font-bold text-navy">
                {formatNumber(stats.summary.total_schools)}
                <span className="ml-1.5 font-body text-base font-normal text-ink-muted">แห่ง</span>
              </p>
              <p className="mt-2 text-ink-muted">
                สื่อเผยแพร่ {formatNumber(stats.summary.published_media)} จาก{' '}
                {formatNumber(stats.summary.total_media)} รายการ
              </p>
            </div>
          </div>

          {/* กราฟผู้เข้าชมไม่ซ้ำรายวัน */}
          <div className="rounded-[16px] border border-border bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="font-heading text-[22px] font-semibold text-navy">
                  ผู้เข้าชมไม่ซ้ำรายวัน
                </h2>
                <p className="mt-1 text-ink-muted">
                  นับจำนวนผู้เข้าชมเว็บไซต์แบบไม่ซ้ำต่อวัน (รวม {stats.daily_visits.length} วัน)
                </p>
              </div>
              <span className="inline-flex items-center rounded-full bg-sky-soft px-3 py-1 font-medium text-navy">
                รวม {formatNumber(stats.summary.total_daily_unique_visits)} คน-วัน
              </span>
            </div>

            {stats.daily_visits.length === 0 ? (
              <p className="mt-4 rounded-[14px] border border-border bg-sky-soft/50 p-4 text-navy">
                ยังไม่มีข้อมูลผู้เข้าชมในช่วงวันที่ที่เลือก ลองเปลี่ยนช่วงวันที่หรือเลือก “ทั้งหมด”
              </p>
            ) : (
              <div
                className="mt-5 max-h-[360px] space-y-3 overflow-y-auto pr-1"
                role="list"
                aria-label="กราฟจำนวนผู้เข้าชมไม่ซ้ำรายวัน"
              >
                {stats.daily_visits.map((day) => (
                  <div
                    key={day.date}
                    role="listitem"
                    className="grid grid-cols-[120px_1fr_84px] items-center gap-3"
                  >
                    <span className="font-medium text-navy">{formatThaiDate(day.date)}</span>
                    <div
                      className="h-5 w-full overflow-hidden rounded-full bg-sky-soft"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: percentWidth(day.unique_visitors, maxDailyVisitors) }}
                      />
                    </div>
                    <span className="text-right font-semibold text-navy">
                      {formatNumber(day.unique_visitors)} คน
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ยอดเปิดดูและยอดดาวน์โหลดแยกตามสื่อ */}
          <div className="rounded-[16px] border border-border bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-heading text-[22px] font-semibold text-navy">
                  ยอดเปิดดูและยอดดาวน์โหลดแยกตามสื่อ
                </h2>
                <p className="mt-1 text-ink-muted">
                  เรียงตามยอดดาวน์โหลดและยอดเปิดดูมากที่สุด (รวมสื่อที่ถูกซ่อนเพื่อคงสถิติย้อนหลัง)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-navy">
                <span className="inline-flex items-center gap-2">
                  <span
                    className="inline-block h-3.5 w-3.5 rounded border border-primary bg-sky"
                    aria-hidden="true"
                  />
                  ยอดเปิดดู (ครั้ง)
                </span>
                <span className="inline-flex items-center gap-2">
                  <span
                    className="inline-block h-3.5 w-3.5 rounded bg-primary"
                    aria-hidden="true"
                  />
                  ยอดดาวน์โหลด (ครั้ง)
                </span>
              </div>
            </div>

            {stats.media_stats.length === 0 ? (
              <p className="mt-4 rounded-[14px] border border-border bg-sky-soft/50 p-4 text-navy">
                ยังไม่มีสื่อการสอนในระบบ กรุณาเพิ่มสื่อจากเมนู “สื่อการสอน”
              </p>
            ) : (
              <div className="mt-5 overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border bg-sky-soft text-navy">
                      <th scope="col" className="px-4 py-3 font-semibold">
                        ชื่อสื่อการสอน
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        กลุ่มสาระ
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        สถานะ
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        ยอดเปิดดู
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        ยอดดาวน์โหลด
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.media_stats.map((item) => (
                      <tr key={item.id} className="border-b border-border align-top">
                        <td className="px-4 py-3">
                          <Link
                            to={`/admin/media/${item.id}/edit`}
                            className="font-medium text-primary hover:text-primary-hover hover:underline"
                          >
                            {item.title}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-ink-muted">{item.subject_name}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-3 py-1 text-sm font-medium ${STATUS_BADGE[item.status]}`}
                          >
                            {STATUS_LABEL[item.status]}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="min-w-[140px]">
                            <span className="font-semibold text-navy">
                              {formatNumber(item.view_count)} ครั้ง
                            </span>
                            <div
                              className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-sky-soft"
                              aria-hidden="true"
                            >
                              <div
                                className="h-full rounded-full border border-primary/50 bg-sky"
                                style={{ width: percentWidth(item.view_count, maxMediaViews) }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="min-w-[140px]">
                            <span className="font-semibold text-primary">
                              {formatNumber(item.download_count)} ครั้ง
                            </span>
                            <div
                              className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-sky-soft"
                              aria-hidden="true"
                            >
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{
                                  width: percentWidth(item.download_count, maxMediaDownloads),
                                }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-sky-soft/60 font-semibold text-navy">
                      <td colSpan={3} className="px-4 py-3">
                        รวมทั้งหมด ({formatNumber(stats.media_stats.length)} รายการ)
                      </td>
                      <td className="px-4 py-3">{formatNumber(mediaTotals.views)} ครั้ง</td>
                      <td className="px-4 py-3 text-primary">
                        {formatNumber(mediaTotals.downloads)} ครั้ง
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* สรุปตามโรงเรียน ช่วงชั้น และวิชา */}
          <div className="grid gap-6 lg:grid-cols-3">
            {/* สรุปตามโรงเรียน */}
            <div className="rounded-[16px] border border-border bg-white p-5">
              <h2 className="font-heading text-[20px] font-semibold text-navy">
                สรุปตามสถานศึกษา
              </h2>
              <p className="mt-1 text-ink-muted">
                {stats.summary.total_schools > 50
                  ? `แสดง 50 อันดับแรกจากทั้งหมด ${formatNumber(stats.summary.total_schools)} แห่ง`
                  : `จำนวนดาวน์โหลดแยกตามโรงเรียน (${formatNumber(stats.summary.total_schools)} แห่ง)`}
              </p>

              {stats.by_school.length === 0 ? (
                <p className="mt-4 rounded-[14px] border border-border bg-sky-soft/50 p-4 text-navy">
                  ยังไม่มีข้อมูลการดาวน์โหลดในช่วงวันที่ที่เลือก
                </p>
              ) : (
                <ul className="mt-4 max-h-[360px] space-y-3 overflow-y-auto pr-1">
                  {stats.by_school.map((row) => (
                    <li key={row.school_name} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-ink">{row.school_name}</span>
                        <span className="shrink-0 font-semibold text-navy">
                          {formatNumber(row.download_count)} ครั้ง
                        </span>
                      </div>
                      <div
                        className="h-2.5 w-full overflow-hidden rounded-full bg-sky-soft"
                        aria-hidden="true"
                      >
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{
                            width: percentWidth(row.download_count, maxSchoolDownloads),
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* สรุปตามช่วงชั้น */}
            <div className="rounded-[16px] border border-border bg-white p-5">
              <h2 className="font-heading text-[20px] font-semibold text-navy">
                สรุปตามช่วงชั้นที่สอน
              </h2>
              <p className="mt-1 text-ink-muted">
                ผู้ดาวน์โหลด 1 ครั้งสามารถเลือกช่วงชั้นที่สอนได้หลายชั้น
              </p>

              {stats.by_grade.length === 0 ? (
                <p className="mt-4 rounded-[14px] border border-border bg-sky-soft/50 p-4 text-navy">
                  ยังไม่มีข้อมูลระดับชั้นในระบบ
                </p>
              ) : (
                <ul className="mt-4 max-h-[360px] space-y-3 overflow-y-auto pr-1">
                  {stats.by_grade.map((row) => (
                    <li key={row.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-ink">
                            {row.short_name} ({row.name})
                          </span>
                          <span className="rounded-full bg-sky-soft px-2.5 py-0.5 text-sm font-medium text-navy">
                            {row.stage === 'primary' ? 'ประถม' : 'มัธยม'}
                          </span>
                        </div>
                        <span className="shrink-0 font-semibold text-navy">
                          {formatNumber(row.download_count)} ครั้ง
                        </span>
                      </div>
                      <div
                        className="h-2.5 w-full overflow-hidden rounded-full bg-sky-soft"
                        aria-hidden="true"
                      >
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{
                            width: percentWidth(row.download_count, maxGradeDownloads),
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* สรุปตามวิชา */}
            <div className="rounded-[16px] border border-border bg-white p-5">
              <h2 className="font-heading text-[20px] font-semibold text-navy">
                สรุปตามวิชาที่สนใจ
              </h2>
              <p className="mt-1 text-ink-muted">
                จำนวนครั้งการดาวน์โหลดแยกตามวิชาที่ผู้ดาวน์โหลดระบุ
              </p>

              {stats.by_subject.length === 0 ? (
                <p className="mt-4 rounded-[14px] border border-border bg-sky-soft/50 p-4 text-navy">
                  ยังไม่มีข้อมูลกลุ่มสาระในระบบ
                </p>
              ) : (
                <ul className="mt-4 max-h-[360px] space-y-3 overflow-y-auto pr-1">
                  {stats.by_subject.map((row) => (
                    <li key={row.id} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-ink">{row.name}</span>
                        <span className="shrink-0 font-semibold text-navy">
                          {formatNumber(row.download_count)} ครั้ง
                        </span>
                      </div>
                      <div
                        className="h-2.5 w-full overflow-hidden rounded-full bg-sky-soft"
                        aria-hidden="true"
                      >
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{
                            width: percentWidth(row.download_count, maxSubjectDownloads),
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}

      {/* ตารางผู้ดาวน์โหลด */}
      <div className="rounded-[16px] border border-border bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-[22px] font-semibold text-navy">
              ตารางผู้ดาวน์โหลด
            </h2>
            <p className="mt-1 text-ink-muted">
              แสดงข้อมูลเฉพาะผู้ดูแลระบบ เรียงจากรายการล่าสุด{' '}
              {downloads ? `(ทั้งหมด ${formatNumber(downloads.pagination.total)} รายการ)` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onExportCsv()}
            disabled={exportingCsv}
            className="inline-flex min-h-[44px] items-center rounded-[10px] border border-primary bg-white px-4 font-medium text-primary hover:bg-sky-soft disabled:opacity-60"
          >
            {exportingCsv ? 'กำลังส่งออก CSV...' : 'ดาวน์โหลดไฟล์ CSV'}
          </button>
        </div>

        {downloadsError && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-danger bg-white px-4 py-3 text-danger"
          >
            <span>{downloadsError}</span>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="min-h-[44px] rounded-[10px] border border-primary bg-white px-4 font-medium text-primary hover:bg-sky-soft"
            >
              ลองใหม่
            </button>
          </div>
        )}

        {downloadsLoading && !downloads && (
          <p role="status" className="mt-4 text-ink-muted">
            กำลังโหลดรายการผู้ดาวน์โหลด...
          </p>
        )}

        {downloads && downloads.items.length === 0 && (
          <p className="mt-4 rounded-[14px] border border-border bg-sky-soft/50 p-4 text-navy">
            ไม่พบข้อมูลผู้ดาวน์โหลดในช่วงวันที่ที่เลือก ลองขยายช่วงวันที่หรือกด “ล้างตัวกรอง”
          </p>
        )}

        {downloads && downloads.items.length > 0 && (
          <>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-border bg-sky-soft text-navy">
                    <th scope="col" className="px-4 py-3 font-semibold">
                      วันเวลา
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      ผู้ดาวน์โหลด
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      สถานศึกษา
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      วิชาที่สนใจ
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      ช่วงชั้นที่สอน
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      สื่อและไฟล์ที่ดาวน์โหลด
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {downloads.items.map((row) => (
                    <tr key={row.id} className="border-b border-border align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-ink-muted">
                        {formatThaiDateTime(row.created_at)}
                      </td>
                      <td className="px-4 py-3 font-medium text-navy">{row.downloader_name}</td>
                      <td className="px-4 py-3 text-ink">{row.school_name}</td>
                      <td className="px-4 py-3 text-ink">{row.interested_subject_name}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {row.grades.map((g) => (
                            <span
                              key={g.id}
                              className="inline-flex rounded-full bg-sky-soft px-2.5 py-0.5 text-sm font-medium text-navy"
                            >
                              {g.short_name}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-navy">{row.media_title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                          <span className="rounded-full border border-border bg-white px-2.5 py-0.5 font-medium text-navy">
                            {FILE_KIND_LABEL[row.file_kind] ?? row.file_kind}
                          </span>
                          <span className="break-all">{row.file_name}</span>
                        </div>
                        <p className="mt-1 text-sm text-ink-muted">
                          รุ่นคำยินยอม: {row.consent_version}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {downloads.pagination.total_pages > 1 && (
              <nav
                aria-label="เปลี่ยนหน้าตารางผู้ดาวน์โหลด"
                className="mt-5 flex flex-wrap items-center justify-between gap-3"
              >
                <p className="text-ink-muted">
                  หน้า {formatNumber(downloads.pagination.page)} จาก{' '}
                  {formatNumber(downloads.pagination.total_pages)} (ทั้งหมด{' '}
                  {formatNumber(downloads.pagination.total)} รายการ)
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={downloads.pagination.page <= 1 || downloadsLoading}
                    onClick={() => onSelectPage(downloads.pagination.page - 1)}
                    className="min-h-[44px] rounded-[10px] border border-primary bg-white px-4 font-medium text-primary hover:bg-sky-soft disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    ก่อนหน้า
                  </button>
                  <button
                    type="button"
                    disabled={
                      downloads.pagination.page >= downloads.pagination.total_pages ||
                      downloadsLoading
                    }
                    onClick={() => onSelectPage(downloads.pagination.page + 1)}
                    className="min-h-[44px] rounded-[10px] border border-primary bg-white px-4 font-medium text-primary hover:bg-sky-soft disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    ถัดไป
                  </button>
                </div>
              </nav>
            )}
          </>
        )}
      </div>
    </section>
  )
}
