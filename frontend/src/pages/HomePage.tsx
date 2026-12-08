import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import MediaCard from '../components/MediaCard'
import { SITE_CONTENT } from '../content/siteContent'
import {
  ApiError,
  apiRequest,
  brandUrl,
  type PublicGrade,
  type PublicMediaItem,
  type PublicMediaListResponse,
  type PublicSubject,
} from '../lib/api'
import { getSubjectInitial } from '../lib/format'

function HeroDecorativeCards() {
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto hidden h-[360px] w-full max-w-[420px] items-center justify-center select-none min-[900px]:flex"
    >
      {/* ใบหลังซ้าย */}
      <div className="absolute top-8 left-3 w-[230px] -rotate-8 rounded-[16px] border border-border bg-sky-soft p-4">
        <div className="h-24 rounded-[12px] bg-sky/45 p-3">
          <svg viewBox="0 0 120 60" className="h-full w-full" fill="none">
            <rect x="4" y="8" width="44" height="44" rx="8" fill="#FFFFFF" />
            <path d="M16 30h20M26 20v20" stroke="#0A6AA8" strokeWidth="3.5" strokeLinecap="round" />
            <rect x="58" y="14" width="54" height="10" rx="5" fill="#0B3A5E" fillOpacity="0.22" />
            <rect x="58" y="32" width="38" height="10" rx="5" fill="#0B3A5E" fillOpacity="0.14" />
          </svg>
        </div>
        <div className="mt-3 h-3 w-3/4 rounded-full bg-navy/20" />
        <div className="mt-2 h-2.5 w-1/2 rounded-full bg-navy/12" />
      </div>

      {/* ใบหลังขวา */}
      <div className="absolute right-2 bottom-8 w-[230px] rotate-7 rounded-[16px] border border-border bg-white p-4">
        <div className="h-24 rounded-[12px] bg-sky-soft p-3">
          <svg viewBox="0 0 120 60" className="h-full w-full" fill="none">
            <circle cx="30" cy="30" r="18" fill="#7DCBF2" />
            <polygon points="26,22 40,30 26,38" fill="#0B3A5E" />
            <rect x="58" y="16" width="50" height="9" rx="4.5" fill="#0A6AA8" fillOpacity="0.3" />
            <rect x="58" y="32" width="36" height="9" rx="4.5" fill="#0B3A5E" fillOpacity="0.16" />
          </svg>
        </div>
        <div className="mt-3 flex gap-2">
          <div className="h-4 w-12 rounded-full bg-sky-soft" />
          <div className="h-4 w-16 rounded-full bg-sky/40" />
        </div>
        <div className="mt-2.5 h-3 w-5/6 rounded-full bg-navy/18" />
      </div>

      {/* ใบหลักด้านหน้า */}
      <div className="relative z-10 w-[264px] -rotate-2 rounded-[16px] border-2 border-primary bg-white p-5">
        <div className="flex h-32 items-center justify-center rounded-[14px] bg-sky-soft p-4">
          <svg viewBox="0 0 180 90" className="h-full w-full" fill="none">
            <rect x="8" y="10" width="164" height="70" rx="12" fill="#FFFFFF" stroke="#CFE3F1" strokeWidth="2" />
            <path d="M36 58V32l24-10 24 10v26" stroke="#0B3A5E" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M60 22v36" stroke="#7DCBF2" strokeWidth="3" />
            <circle cx="128" cy="40" r="16" fill="#0A6AA8" />
            <path d="M123 34l12 6-12 6V34z" fill="#FFFFFF" />
            <rect x="26" y="64" width="70" height="6" rx="3" fill="#CFE3F1" />
          </svg>
        </div>
        <div className="mt-4 flex items-center gap-2">
          <span className="inline-block h-5 w-14 rounded-full bg-sky-soft" />
          <span className="inline-block h-5 w-20 rounded-full border border-border bg-white" />
        </div>
        <div className="mt-3 h-3.5 w-11/12 rounded-full bg-navy/80" />
        <div className="mt-2 h-3.5 w-2/3 rounded-full bg-navy/30" />
        <div className="mt-4 flex items-center justify-between">
          <div className="h-2.5 w-20 rounded-full bg-border" />
          <div className="h-7 w-20 rounded-[10px] bg-primary" />
        </div>
      </div>
    </div>
  )
}

export default function HomePage() {
  const navigate = useNavigate()
  const [keyword, setKeyword] = useState('')
  const [selectedGrade, setSelectedGrade] = useState('')

  const [subjects, setSubjects] = useState<PublicSubject[]>([])
  const [grades, setGrades] = useState<PublicGrade[]>([])
  const [latestMedia, setLatestMedia] = useState<PublicMediaItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const controllerRef = useRef<AbortController | null>(null)

  const loadData = useCallback(async () => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setLoading(true)
    setError(null)
    try {
      const [subjectsRes, gradesRes, mediaRes] = await Promise.all([
        apiRequest<{ items: PublicSubject[] }>('subjects', { signal: controller.signal }),
        apiRequest<{ items: PublicGrade[] }>('grades', { signal: controller.signal }),
        apiRequest<PublicMediaListResponse>('media?per_page=4', { signal: controller.signal }),
      ])
      setSubjects(subjectsRes.items)
      setGrades(gradesRes.items)
      setLatestMedia(mediaRes.items)
    } catch (err) {
      if (controller.signal.aborted) return
      setError(
        err instanceof ApiError
          ? err.message
          : 'ไม่สามารถโหลดข้อมูลคลังสื่อได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง',
      )
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void loadData()
    return () => controllerRef.current?.abort()
  }, [loadData])

  function handleHeroSearch(e: FormEvent) {
    e.preventDefault()
    const params = new URLSearchParams()
    const trimmed = keyword.trim()
    if (trimmed !== '') params.set('q', trimmed)
    if (selectedGrade !== '') params.set('grade', selectedGrade)
    const qs = params.toString()
    navigate(qs === '' ? '/search' : `/search?${qs}`)
  }

  return (
    <div>
      {/* ส่วนนำ (Hero) */}
      <section className="bg-white py-12 min-[900px]:py-16">
        <div className="mx-auto max-w-[1200px] px-4 min-[900px]:px-8">
          <div className="grid items-center gap-10 min-[900px]:grid-cols-[1.15fr_0.85fr]">
            <div>
              <p className="inline-block rounded-full bg-sky-soft px-4 py-1.5 font-medium text-navy">
                ผลงานจากรายวิชานวัตกรรมและเทคโนโลยีสารสนเทศฯ
              </p>
              <h1 className="mt-4 font-heading text-[30px] leading-[1.25] font-bold text-navy min-[900px]:text-[48px]">
                เปิดคลัง หาสื่อที่ใช่ แล้วนำไปสอน
              </h1>
              <p className="mt-4 max-w-[60ch] text-ink-muted">
                รวบรวมสื่อการเรียนการสอน วิดีโอสาธิต คู่มือ และแผนการสอนสำหรับครูผู้สอน
                เลือกค้นหาตามกลุ่มสาระและระดับชั้นเพื่อนำไปประยุกต์ใช้ในห้องเรียนได้ทันที
              </p>

              <form
                onSubmit={handleHeroSearch}
                role="search"
                aria-label="ค้นหาสื่อการสอนจากหน้าแรก"
                className="mt-6 rounded-[16px] border border-border bg-sky-soft p-3"
              >
                <div className="flex flex-col gap-3 min-[900px]:flex-row min-[900px]:items-center">
                  <div className="flex-1">
                    <label htmlFor="home-search-q" className="sr-only">
                      คำค้นหาสื่อการสอน
                    </label>
                    <input
                      id="home-search-q"
                      type="search"
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      placeholder="ค้นหาชื่อสื่อ หรือเนื้อหาที่ต้องการ..."
                      className="min-h-[44px] w-full rounded-[10px] border border-input-border bg-white px-3.5 text-ink placeholder:text-ink-muted"
                    />
                  </div>
                  <div className="min-[900px]:w-48">
                    <label htmlFor="home-search-grade" className="sr-only">
                      ระดับชั้น
                    </label>
                    <select
                      id="home-search-grade"
                      value={selectedGrade}
                      onChange={(e) => setSelectedGrade(e.target.value)}
                      className="min-h-[44px] w-full rounded-[10px] border border-input-border bg-white px-3.5 text-ink"
                    >
                      <option value="">ทุกระดับชั้น</option>
                      {grades.map((grade) => (
                        <option key={grade.id} value={String(grade.id)}>
                          {grade.short_name} — {grade.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="min-h-[44px] shrink-0 rounded-[10px] bg-primary px-6 font-medium text-white transition-colors hover:bg-primary-hover"
                  >
                    ค้นหา
                  </button>
                </div>
              </form>
            </div>

            <HeroDecorativeCards />
          </div>
        </div>
      </section>

      {/* เลือกตามกลุ่มสาระการเรียนรู้ */}
      <section id="subjects" className="scroll-mt-4 bg-sky-soft py-12 min-[900px]:py-16">
        <div className="mx-auto max-w-[1200px] px-4 min-[900px]:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-heading text-[24px] font-bold text-navy min-[900px]:text-[30px]">
                เลือกตามกลุ่มสาระการเรียนรู้
              </h2>
              <p className="mt-1 text-ink-muted">
                เลือกกลุ่มสาระที่ต้องการเพื่อดูรายการสื่อการสอนที่เกี่ยวข้อง
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-6 rounded-[16px] border border-danger bg-white p-6"
            >
              <p className="font-medium text-danger">{error}</p>
              <button
                type="button"
                onClick={() => void loadData()}
                className="mt-4 min-h-[44px] rounded-[10px] bg-primary px-5 font-medium text-white hover:bg-primary-hover"
              >
                ลองโหลดใหม่
              </button>
            </div>
          )}

          {loading ? (
            <p className="mt-6 text-ink-muted" role="status">
              กำลังโหลดรายการกลุ่มสาระการเรียนรู้...
            </p>
          ) : !error && subjects.length === 0 ? (
            <div className="mt-6 rounded-[16px] border border-border bg-white p-6 text-ink-muted">
              ยังไม่มีกลุ่มสาระการเรียนรู้ที่เปิดใช้งานในขณะนี้
            </div>
          ) : !error ? (
            <div className="mt-6 grid gap-4 sm:grid-cols-2 min-[900px]:grid-cols-3">
              {subjects.map((subject) => (
                <Link
                  key={subject.id}
                  to={`/search?subject=${subject.id}`}
                  className="group flex min-h-[76px] items-center gap-4 rounded-[16px] border border-border bg-white p-4 transition-colors hover:border-primary"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-sky-soft font-heading text-[20px] font-bold text-navy"
                  >
                    {getSubjectInitial(subject.name)}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium text-navy transition-colors group-hover:text-primary">
                      {subject.name}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* สื่อที่เพิ่มล่าสุด */}
      <section className="bg-white py-12 min-[900px]:py-16">
        <div className="mx-auto max-w-[1200px] px-4 min-[900px]:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-heading text-[24px] font-bold text-navy min-[900px]:text-[30px]">
              สื่อที่เพิ่มล่าสุด
            </h2>
            <Link
              to="/search"
              className="inline-flex min-h-[44px] items-center font-medium text-primary underline hover:text-primary-hover"
            >
              ดูสื่อทั้งหมด
            </Link>
          </div>

          {loading ? (
            <p className="mt-6 text-ink-muted" role="status">
              กำลังโหลดรายการสื่อล่าสุด...
            </p>
          ) : error ? (
            <div className="mt-6 rounded-[16px] border border-border bg-white p-6 text-ink-muted">
              ไม่สามารถโหลดสื่อล่าสุดได้ กรุณากดลองโหลดใหม่อีกครั้ง
            </div>
          ) : latestMedia.length === 0 ? (
            <div className="mt-6 rounded-[16px] border border-border bg-white p-6">
              <p className="text-ink-muted">ยังไม่มีสื่อการสอนที่เผยแพร่ในขณะนี้</p>
              <Link
                to="/search"
                className="mt-4 inline-flex min-h-[44px] items-center rounded-[10px] border border-primary px-5 font-medium text-primary hover:bg-sky-soft"
              >
                ไปหน้าค้นหาสื่อ
              </Link>
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-6">
              {latestMedia.map((item) => (
                <MediaCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* เลือกตามระดับชั้น */}
      <section className="border-t border-border bg-white py-12 min-[900px]:py-16">
        <div className="mx-auto max-w-[1200px] px-4 min-[900px]:px-8">
          <h2 className="font-heading text-[24px] font-bold text-navy min-[900px]:text-[30px]">
            เลือกตามระดับชั้น
          </h2>
          <p className="mt-1 text-ink-muted">
            กรองสื่อการสอนให้เหมาะกับช่วงชั้นที่สอนได้ทันที
          </p>

          {loading ? (
            <p className="mt-6 text-ink-muted" role="status">
              กำลังโหลดรายการระดับชั้น...
            </p>
          ) : !error && grades.length === 0 ? (
            <div className="mt-6 rounded-[16px] border border-border bg-white p-6 text-ink-muted">
              ยังไม่มีรายการระดับชั้นที่เปิดใช้งาน
            </div>
          ) : !error ? (
            <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 min-[900px]:grid-cols-6">
              {grades.map((grade) => (
                <Link
                  key={grade.id}
                  to={`/search?grade=${grade.id}`}
                  className="group flex min-h-[76px] flex-col items-center justify-center rounded-[16px] border border-border bg-white px-4 py-4 text-center transition-colors hover:border-primary"
                >
                  <span className="font-heading text-[22px] font-bold text-navy transition-colors group-hover:text-primary">
                    {grade.short_name}
                  </span>
                  <span className="mt-1 text-[14px] text-ink-muted">{grade.name}</span>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* เกี่ยวกับเรา */}
      <section
        id="about"
        className="surface-navy scroll-mt-4 bg-navy py-12 text-white min-[900px]:py-16"
      >
        <div className="mx-auto max-w-[1200px] px-4 min-[900px]:px-8">
          <div className="grid items-center gap-8 min-[900px]:grid-cols-[1fr_auto]">
            <div>
              <h2 className="font-heading text-[24px] font-bold text-white min-[900px]:text-[30px]">
                เกี่ยวกับเรา
              </h2>
              <p className="mt-4 max-w-[64ch] text-border">
                เว็บไซต์{SITE_CONTENT.siteName} เป็นผลผลิตจาก{SITE_CONTENT.courseOrigin}{' '}
                {SITE_CONTENT.fullAffiliation} เพื่อรวบรวมและเผยแพร่สื่อการเรียนการสอน
                วิดีโอสาธิต คู่มือ และแผนการสอนให้ครูผู้สอนและผู้สนใจสามารถนำไปประยุกต์ใช้ในการจัดการเรียนรู้ได้อย่างสะดวก
              </p>
              <div className="mt-6">
                <Link
                  to="/search"
                  className="inline-flex min-h-[44px] items-center rounded-[10px] bg-white px-6 font-semibold text-navy transition-colors hover:bg-sky-soft"
                >
                  ค้นหาสื่อ
                </Link>
              </div>
            </div>

            <div className="inline-flex items-center justify-center justify-self-start rounded-[16px] bg-white p-8 min-[900px]:justify-self-end">
              <img
                src={brandUrl('logo-full.png')}
                alt="โลโก้ TRU EdTech"
                className="h-16 w-auto max-w-full object-contain"
              />
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
