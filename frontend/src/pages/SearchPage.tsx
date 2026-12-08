import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import MediaCard from '../components/MediaCard'
import {
  ApiError,
  apiRequest,
  type PaginationMeta,
  type PublicGrade,
  type PublicMediaItem,
  type PublicMediaListResponse,
  type PublicSubject,
} from '../lib/api'

function parsePositiveId(value: string | null): string {
  if (!value) return ''
  const trimmed = value.trim()
  return /^[1-9]\d*$/.test(trimmed) ? trimmed : ''
}

function parsePage(value: string | null): number {
  if (!value) return 1
  const trimmed = value.trim()
  if (!/^[1-9]\d*$/.test(trimmed)) return 1
  const num = Number(trimmed)
  return Number.isSafeInteger(num) && num >= 1 ? num : 1
}

function buildPageList(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1)
  }
  const pages = new Set<number>([1, total, current, current - 1, current + 1])
  const sorted = Array.from(pages)
    .filter((p) => p >= 1 && p <= total)
    .sort((a, b) => a - b)

  const out: Array<number | 'ellipsis'> = []
  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i]
    if (i > 0 && p - sorted[i - 1] > 1) {
      out.push('ellipsis')
    }
    out.push(p)
  }
  return out
}

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams()

  const urlQ = (searchParams.get('q') ?? '').trim()
  const urlSubject = parsePositiveId(searchParams.get('subject'))
  const urlGrade = parsePositiveId(searchParams.get('grade'))
  const urlPage = parsePage(searchParams.get('page'))

  const [keywordInput, setKeywordInput] = useState(urlQ)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  const [subjects, setSubjects] = useState<PublicSubject[]>([])
  const [grades, setGrades] = useState<PublicGrade[]>([])
  const [taxonomyError, setTaxonomyError] = useState<string | null>(null)

  const [items, setItems] = useState<PublicMediaItem[]>([])
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: urlPage,
    per_page: 12,
    total: 0,
    total_pages: 0,
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const mediaControllerRef = useRef<AbortController | null>(null)
  const resultsTopRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setKeywordInput(urlQ)
  }, [urlQ])

  const loadTaxonomy = useCallback(async () => {
    setTaxonomyError(null)
    try {
      const [subjectsRes, gradesRes] = await Promise.all([
        apiRequest<{ items: PublicSubject[] }>('subjects'),
        apiRequest<{ items: PublicGrade[] }>('grades'),
      ])
      setSubjects(subjectsRes.items)
      setGrades(gradesRes.items)
    } catch (err) {
      setTaxonomyError(
        err instanceof ApiError
          ? err.message
          : 'โหลดตัวเลือกกลุ่มสาระและระดับชั้นไม่สำเร็จ',
      )
    }
  }, [])

  useEffect(() => {
    void loadTaxonomy()
  }, [loadTaxonomy])

  const loadMedia = useCallback(async () => {
    mediaControllerRef.current?.abort()
    const controller = new AbortController()
    mediaControllerRef.current = controller
    setLoading(true)
    setLoadError(null)
    try {
      const params = new URLSearchParams()
      if (urlQ !== '') params.set('q', urlQ)
      if (urlSubject !== '') params.set('subject', urlSubject)
      if (urlGrade !== '') params.set('grade', urlGrade)
      if (urlPage > 1) params.set('page', String(urlPage))
      const qs = params.toString()
      const res = await apiRequest<PublicMediaListResponse>(
        qs === '' ? 'media' : `media?${qs}`,
        { signal: controller.signal },
      )
      setItems(res.items)
      setPagination(res.pagination)
    } catch (err) {
      if (controller.signal.aborted) return
      setLoadError(
        err instanceof ApiError
          ? err.message
          : 'ไม่สามารถโหลดผลการค้นหาได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง',
      )
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false)
      }
    }
  }, [urlQ, urlSubject, urlGrade, urlPage])

  useEffect(() => {
    void loadMedia()
    return () => mediaControllerRef.current?.abort()
  }, [loadMedia])

  function applyQuery(next: {
    q?: string
    subject?: string
    grade?: string
    page?: number
  }) {
    const nextQ = (next.q ?? urlQ).trim()
    const nextSubject = next.subject !== undefined ? next.subject : urlSubject
    const nextGrade = next.grade !== undefined ? next.grade : urlGrade
    const nextPage = next.page ?? 1

    const params = new URLSearchParams()
    if (nextQ !== '') params.set('q', nextQ)
    if (nextSubject !== '') params.set('subject', nextSubject)
    if (nextGrade !== '') params.set('grade', nextGrade)
    if (nextPage > 1) params.set('page', String(nextPage))
    setSearchParams(params)
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault()
    applyQuery({ q: keywordInput, page: 1 })
  }

  function handleClearAll() {
    setKeywordInput('')
    setSearchParams(new URLSearchParams())
  }

  function handlePageChange(nextPage: number) {
    applyQuery({ page: nextPage })
    resultsTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const activeSubjectObj = subjects.find((s) => String(s.id) === urlSubject) ?? null
  const activeGradeObj = grades.find((g) => String(g.id) === urlGrade) ?? null
  const activeSidebarFilterCount = (urlSubject !== '' ? 1 : 0) + (urlGrade !== '' ? 1 : 0)
  const hasAnyFilter = urlQ !== '' || urlSubject !== '' || urlGrade !== ''

  const pageNumbers = buildPageList(pagination.page, pagination.total_pages)

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 min-[900px]:px-8 min-[900px]:py-12">
      {/* เส้นทางนำทาง */}
      <nav aria-label="เส้นทางนำทาง" className="text-ink-muted">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link to="/" className="text-primary underline hover:text-primary-hover">
              หน้าแรก
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="font-medium text-ink">
            ค้นหาสื่อการสอน
          </li>
        </ol>
      </nav>

      {/* หัวข้อหน้า */}
      <h1 className="mt-3 font-heading text-[28px] leading-[1.3] font-bold text-navy min-[900px]:text-[36px]">
        ค้นหาสื่อการสอน
      </h1>

      {/* แผงค้นหาด้วยคำค้นเต็มความกว้าง */}
      <form
        onSubmit={handleSearchSubmit}
        role="search"
        aria-label="ค้นหาสื่อการสอนด้วยคำค้น"
        className="mt-5 rounded-[16px] border border-border bg-sky-soft p-3 sm:p-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex-1">
            <label htmlFor="search-page-q" className="sr-only">
              คำค้นหาสื่อการสอน
            </label>
            <input
              id="search-page-q"
              type="search"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="พิมพ์ชื่อสื่อ หรือคำสำคัญที่ต้องการค้นหา..."
              className="min-h-[44px] w-full rounded-[10px] border border-input-border bg-white px-3.5 text-ink placeholder:text-ink-muted"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] shrink-0 rounded-[10px] bg-primary px-6 font-medium text-white transition-colors hover:bg-primary-hover"
          >
            ค้นหา
          </button>
        </div>
      </form>

      {/* ตัวกรองด้านซ้าย + ผลลัพธ์ด้านขวา */}
      <div className="mt-8 flex flex-col gap-8 min-[900px]:flex-row min-[900px]:items-start">
        <aside className="min-[900px]:w-[264px] min-[900px]:shrink-0">
          {/* ปุ่มพับ/เปิดตัวกรองบนจอแคบกว่า 900px */}
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            aria-expanded={mobileFiltersOpen}
            aria-controls="search-filters-panel"
            className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-[10px] border border-border bg-white px-4 font-medium text-navy transition-colors hover:border-primary min-[900px]:hidden"
          >
            <span className="flex items-center gap-2">
              <span>ตัวกรองสื่อการสอน</span>
              {activeSidebarFilterCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-sky-soft px-2.5 py-0.5 text-[14px] font-semibold text-navy">
                  เลือกอยู่ {activeSidebarFilterCount}
                </span>
              )}
            </span>
            <span aria-hidden="true" className="text-primary">
              {mobileFiltersOpen ? 'ซ่อนตัวกรอง ▲' : 'แสดงตัวกรอง ▼'}
            </span>
          </button>

          {/* แผงตัวกรองชุดเดียวสำหรับทั้งมือถือและเดสก์ท็อป */}
          <div
            id="search-filters-panel"
            className={`${
              mobileFiltersOpen ? 'mt-3 block' : 'hidden'
            } rounded-[16px] border border-border bg-white p-5 min-[900px]:mt-0 min-[900px]:block`}
          >
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <h2 className="font-heading text-[20px] font-bold text-navy">ตัวกรอง</h2>
              <button
                type="button"
                onClick={handleClearAll}
                disabled={!hasAnyFilter}
                className="inline-flex min-h-[44px] items-center rounded-[10px] px-2 font-medium text-primary underline hover:text-primary-hover disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50"
              >
                ล้างทั้งหมด
              </button>
            </div>

            {taxonomyError && (
              <div role="alert" className="mt-4 rounded-[10px] border border-danger p-3 text-[14px] text-danger">
                <p>{taxonomyError}</p>
                <button
                  type="button"
                  onClick={() => void loadTaxonomy()}
                  className="mt-2 min-h-[44px] rounded-[10px] border border-primary px-3 font-medium text-primary hover:bg-sky-soft"
                >
                  ลองใหม่
                </button>
              </div>
            )}

            {/* ระดับชั้น */}
            <fieldset className="mt-5">
              <legend className="font-heading text-[18px] font-semibold text-navy">
                ระดับชั้น
              </legend>
              <div className="mt-2 space-y-1">
                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[10px] px-2.5 transition-colors hover:bg-sky-soft">
                  <input
                    type="radio"
                    name="grade"
                    value=""
                    checked={urlGrade === ''}
                    onChange={() => applyQuery({ grade: '', page: 1 })}
                    className="h-4 w-4 shrink-0 accent-primary"
                  />
                  <span className={urlGrade === '' ? 'font-semibold text-navy' : 'text-ink'}>
                    ทั้งหมด
                  </span>
                </label>
                {grades.map((grade) => {
                  const gradeVal = String(grade.id)
                  const checked = urlGrade === gradeVal
                  return (
                    <label
                      key={grade.id}
                      className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[10px] px-2.5 transition-colors hover:bg-sky-soft"
                    >
                      <input
                        type="radio"
                        name="grade"
                        value={gradeVal}
                        checked={checked}
                        onChange={() => applyQuery({ grade: gradeVal, page: 1 })}
                        className="h-4 w-4 shrink-0 accent-primary"
                      />
                      <span className={checked ? 'font-semibold text-navy' : 'text-ink'}>
                        {grade.short_name} ({grade.name})
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            {/* กลุ่มสาระการเรียนรู้ */}
            <fieldset className="mt-6 border-t border-border pt-5">
              <legend className="font-heading text-[18px] font-semibold text-navy">
                กลุ่มสาระการเรียนรู้
              </legend>
              <div className="mt-2 space-y-1">
                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[10px] px-2.5 transition-colors hover:bg-sky-soft">
                  <input
                    type="radio"
                    name="subject"
                    value=""
                    checked={urlSubject === ''}
                    onChange={() => applyQuery({ subject: '', page: 1 })}
                    className="h-4 w-4 shrink-0 accent-primary"
                  />
                  <span className={urlSubject === '' ? 'font-semibold text-navy' : 'text-ink'}>
                    ทั้งหมด
                  </span>
                </label>
                {subjects.map((subject) => {
                  const subVal = String(subject.id)
                  const checked = urlSubject === subVal
                  return (
                    <label
                      key={subject.id}
                      className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-[10px] px-2.5 transition-colors hover:bg-sky-soft"
                    >
                      <input
                        type="radio"
                        name="subject"
                        value={subVal}
                        checked={checked}
                        onChange={() => applyQuery({ subject: subVal, page: 1 })}
                        className="h-4 w-4 shrink-0 accent-primary"
                      />
                      <span className={checked ? 'font-semibold text-navy' : 'text-ink'}>
                        {subject.name}
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
          </div>
        </aside>

        {/* ผลลัพธ์ด้านขวา */}
        <section ref={resultsTopRef} className="min-w-0 flex-1" aria-label="ผลการค้นหาสื่อการสอน">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p aria-live="polite" className="font-medium text-navy">
              {loading
                ? 'กำลังค้นหาสื่อการสอน...'
                : `พบสื่อการสอน ${pagination.total.toLocaleString('th-TH')} รายการ`}
            </p>
            {!loading && pagination.total_pages > 1 && (
              <p className="text-ink-muted">
                หน้า {pagination.page} จาก {pagination.total_pages}
              </p>
            )}
          </div>

          {/* ป้ายตัวกรองที่เลือก */}
          {hasAnyFilter && (
            <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="ตัวกรองที่เลือกอยู่">
              {urlQ !== '' && (
                <button
                  type="button"
                  onClick={() => {
                    setKeywordInput('')
                    applyQuery({ q: '', page: 1 })
                  }}
                  aria-label={`เอาคำค้น ${urlQ} ออก`}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-sky-soft px-4 font-medium text-navy transition-colors hover:border-primary"
                >
                  <span>คำค้น: {urlQ}</span>
                  <span aria-hidden="true" className="text-[18px] leading-none font-bold text-primary">
                    ×
                  </span>
                </button>
              )}
              {urlGrade !== '' && (
                <button
                  type="button"
                  onClick={() => applyQuery({ grade: '', page: 1 })}
                  aria-label={`เอาตัวกรองระดับชั้น ${activeGradeObj ? activeGradeObj.name : urlGrade} ออก`}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-sky-soft px-4 font-medium text-navy transition-colors hover:border-primary"
                >
                  <span>
                    ระดับชั้น:{' '}
                    {activeGradeObj
                      ? `${activeGradeObj.short_name} (${activeGradeObj.name})`
                      : `#${urlGrade}`}
                  </span>
                  <span aria-hidden="true" className="text-[18px] leading-none font-bold text-primary">
                    ×
                  </span>
                </button>
              )}
              {urlSubject !== '' && (
                <button
                  type="button"
                  onClick={() => applyQuery({ subject: '', page: 1 })}
                  aria-label={`เอาตัวกรองกลุ่มสาระ ${activeSubjectObj ? activeSubjectObj.name : urlSubject} ออก`}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-sky-soft px-4 font-medium text-navy transition-colors hover:border-primary"
                >
                  <span>
                    กลุ่มสาระ: {activeSubjectObj ? activeSubjectObj.name : `#${urlSubject}`}
                  </span>
                  <span aria-hidden="true" className="text-[18px] leading-none font-bold text-primary">
                    ×
                  </span>
                </button>
              )}
            </div>
          )}

          {/* สถานะโหลด / ผิดพลาด / ว่าง / รายการสื่อ */}
          {loading ? (
            <div
              role="status"
              className="mt-6 rounded-[16px] border border-border bg-white p-8 text-center text-ink-muted"
            >
              กำลังโหลดรายการสื่อการสอน...
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="mt-6 rounded-[16px] border border-danger bg-white p-6"
            >
              <p className="font-medium text-danger">{loadError}</p>
              <button
                type="button"
                onClick={() => void loadMedia()}
                className="mt-4 min-h-[44px] rounded-[10px] bg-primary px-5 font-medium text-white hover:bg-primary-hover"
              >
                ลองโหลดใหม่
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="mt-6 rounded-[16px] border border-border bg-white p-8 text-center">
              <p className="font-heading text-[20px] font-bold text-navy">
                ไม่พบสื่อการสอนที่ตรงกับเงื่อนไข
              </p>
              <p className="mt-2 text-ink-muted">
                ลองเปลี่ยนคำค้นหา หรือปรับตัวกรองกลุ่มสาระและระดับชั้นใหม่อีกครั้ง
              </p>
              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="mt-5 min-h-[44px] rounded-[10px] bg-primary px-6 font-medium text-white transition-colors hover:bg-primary-hover"
                >
                  ล้างตัวกรอง
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-6">
                {items.map((item) => (
                  <MediaCard key={item.id} item={item} />
                ))}
              </div>

              {/* การแบ่งหน้า */}
              {pagination.total_pages > 1 && (
                <nav
                  aria-label="การแบ่งหน้าผลการค้นหา"
                  className="mt-10 flex flex-wrap items-center justify-center gap-2"
                >
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => handlePageChange(pagination.page - 1)}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[10px] border border-border bg-white px-4 font-medium text-navy transition-colors hover:border-primary disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    ก่อนหน้า
                  </button>

                  {pageNumbers.map((entry, idx) =>
                    entry === 'ellipsis' ? (
                      <span
                        key={`ellipsis-${idx}`}
                        aria-hidden="true"
                        className="inline-flex min-h-[44px] min-w-[32px] items-center justify-center text-ink-muted"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={entry}
                        type="button"
                        aria-current={entry === pagination.page ? 'page' : undefined}
                        onClick={() => handlePageChange(entry)}
                        className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[10px] px-3 font-medium transition-colors ${
                          entry === pagination.page
                            ? 'bg-primary font-semibold text-white'
                            : 'border border-border bg-white text-navy hover:border-primary'
                        }`}
                      >
                        {entry}
                      </button>
                    ),
                  )}

                  <button
                    type="button"
                    disabled={pagination.page >= pagination.total_pages}
                    onClick={() => handlePageChange(pagination.page + 1)}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[10px] border border-border bg-white px-4 font-medium text-navy transition-colors hover:border-primary disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    ถัดไป
                  </button>
                </nav>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
