import { useCallback, useEffect, useState, type KeyboardEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import CreativeCommonsNotice from '../components/CreativeCommonsNotice'
import DownloadConsentModal from '../components/DownloadConsentModal'
import {
  ApiError,
  apiUrl,
  fetchPublicMediaBySlug,
  type PublicMediaDetail,
  type PublicMediaDownloadFile,
} from '../lib/api'
import { formatFileSize, formatThaiDate, getFileTypeLabel } from '../lib/format'

const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/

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

type FileGroupProps = {
  heading: string
  files: PublicMediaDownloadFile[]
  usePrimaryButton: boolean
  onSelectDownload: (file: PublicMediaDownloadFile) => void
}

function DownloadFileGroup({
  heading,
  files,
  usePrimaryButton,
  onSelectDownload,
}: FileGroupProps) {
  if (files.length === 0) return null

  return (
    <div className="space-y-3">
      <h3 className="font-heading text-[17px] font-semibold text-navy">{heading}</h3>
      <ul className="space-y-2.5">
        {files.map((file) => {
          const typeLabel = getFileTypeLabel(file.original_name, file.mime_type)
          const sizeLabel = formatFileSize(file.size_bytes)
          return (
            <li
              key={file.id}
              className="rounded-[14px] border border-border bg-white p-3.5"
            >
              <p className="font-medium break-words text-ink">{file.original_name}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[14px] text-ink-muted">
                <span className="inline-block rounded-full bg-sky-soft px-2.5 py-0.5 font-semibold text-navy">
                  {typeLabel}
                </span>
                <span>{sizeLabel}</span>
              </div>
              <button
                type="button"
                onClick={() => onSelectDownload(file)}
                aria-label={`ดาวน์โหลด ${file.original_name}`}
                className={`mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-[10px] px-4 font-medium transition-colors ${
                  usePrimaryButton
                    ? 'bg-primary text-white hover:bg-primary-hover'
                    : 'border border-primary bg-white text-primary hover:bg-sky-soft'
                }`}
              >
                ดาวน์โหลด
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export default function MediaDetailPage() {
  const { slug } = useParams<{ slug: string }>()
  const [media, setMedia] = useState<PublicMediaDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [activeImageIndex, setActiveImageIndex] = useState(0)
  const [failedImageIds, setFailedImageIds] = useState<Set<number>>(() => new Set())
  const [selectedDownloadFile, setSelectedDownloadFile] =
    useState<PublicMediaDownloadFile | null>(null)
  const [downloadedFileName, setDownloadedFileName] = useState<string | null>(null)
  const [reloadTick, setReloadTick] = useState(0)

  const handleRetry = useCallback(() => {
    setReloadTick((prev) => prev + 1)
  }, [])

  useEffect(() => {
    let active = true
    const cleanSlug = (slug ?? '').trim()

    setLoading(true)
    setNotFound(false)
    setLoadError(null)
    setMedia(null)
    setActiveImageIndex(0)
    setFailedImageIds(new Set())
    setSelectedDownloadFile(null)
    setDownloadedFileName(null)

    if (cleanSlug === '') {
      setNotFound(true)
      setLoading(false)
      return () => {
        active = false
      }
    }

    fetchPublicMediaBySlug(cleanSlug)
      .then((res) => {
        if (!active) return
        setMedia(res.item)
      })
      .catch((err: unknown) => {
        if (!active) return
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true)
          return
        }
        setLoadError(
          err instanceof ApiError
            ? err.message
            : 'ไม่สามารถโหลดรายละเอียดสื่อได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง',
        )
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [slug, reloadTick])

  if (loading) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-10 min-[900px]:px-8 min-[900px]:py-12">
        <div
          role="status"
          className="rounded-[16px] border border-border bg-white p-8 text-center text-ink-muted"
        >
          กำลังโหลดรายละเอียดสื่อการสอน...
        </div>
      </div>
    )
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-10 min-[900px]:px-8 min-[900px]:py-12">
        <div className="rounded-[16px] border border-border bg-white p-8">
          <h1 className="font-heading text-[28px] leading-[1.3] font-bold text-navy min-[900px]:text-[36px]">
            ไม่พบสื่อการสอนที่ต้องการ
          </h1>
          <p className="mt-2 text-ink-muted">
            สื่อรายการนี้อาจยังไม่เปิดเผยแพร่ ถูกซ่อนไว้ หรือที่อยู่ลิงก์ไม่ถูกต้อง
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/search"
              className="inline-flex min-h-[44px] items-center rounded-[10px] bg-primary px-5 font-medium text-white transition-colors hover:bg-primary-hover"
            >
              ค้นหาสื่อการสอน
            </Link>
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center rounded-[10px] border border-primary bg-white px-5 font-medium text-primary transition-colors hover:bg-sky-soft"
            >
              กลับหน้าแรก
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (loadError || !media) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-10 min-[900px]:px-8 min-[900px]:py-12">
        <div role="alert" className="rounded-[16px] border border-danger bg-white p-6 sm:p-8">
          <h1 className="font-heading text-[24px] font-bold text-navy">
            เกิดข้อผิดพลาดในการโหลดสื่อการสอน
          </h1>
          <p className="mt-2 text-danger">
            {loadError ?? 'ไม่สามารถโหลดรายละเอียดสื่อได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง'}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex min-h-[44px] items-center rounded-[10px] bg-primary px-5 font-medium text-white transition-colors hover:bg-primary-hover"
            >
              ลองโหลดใหม่
            </button>
            <Link
              to="/search"
              className="inline-flex min-h-[44px] items-center rounded-[10px] border border-primary bg-white px-5 font-medium text-primary transition-colors hover:bg-sky-soft"
            >
              กลับไปหน้าค้นหา
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const images = media.images
  const hasGallery = images.length > 0
  const safeImageIndex = hasGallery ? Math.min(activeImageIndex, images.length - 1) : 0
  const currentImage = hasGallery ? images[safeImageIndex] : null

  const materials = media.files.filter((f) => f.kind === 'material')
  const manuals = media.files.filter((f) => f.kind === 'manual')
  const lessonPlans = media.files.filter((f) => f.kind === 'lesson_plan')

  const primaryMaterial = materials[0] ?? null
  const extraMaterials = primaryMaterial ? materials.slice(1) : []
  const hasAnyDownloadFile = media.files.length > 0
  const hasOtherFilesSection =
    manuals.length > 0 || lessonPlans.length > 0 || extraMaterials.length > 0

  const summaryText = media.summary?.trim() ?? ''
  const precautionsText = media.precautions?.trim() ?? ''
  const howToUseText = media.how_to_use?.trim() ?? ''
  const youtubeVideoId =
    media.youtube_video_id && YOUTUBE_ID_PATTERN.test(media.youtube_video_id)
      ? media.youtube_video_id
      : null
  const webappUrl = safeHttpsUrl(media.webapp_url)

  const hasTextOrVideoContent =
    summaryText !== '' ||
    precautionsText !== '' ||
    howToUseText !== '' ||
    youtubeVideoId !== null

  function handlePrevImage() {
    if (images.length <= 1) return
    setActiveImageIndex((prev) => (prev - 1 + images.length) % images.length)
  }

  function handleNextImage() {
    if (images.length <= 1) return
    setActiveImageIndex((prev) => (prev + 1) % images.length)
  }

  function handleGalleryKeyDown(e: KeyboardEvent<HTMLElement>) {
    if (images.length <= 1) return
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      handlePrevImage()
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      handleNextImage()
    }
  }

  function handleImageError(imageId: number) {
    setFailedImageIds((prev) => {
      if (prev.has(imageId)) return prev
      const next = new Set(prev)
      next.add(imageId)
      return next
    })
  }

  function handleRequestDownload(file: PublicMediaDownloadFile) {
    setDownloadedFileName(null)
    setSelectedDownloadFile(file)
  }

  function handleDownloadStarted(file: PublicMediaDownloadFile) {
    setSelectedDownloadFile(null)
    setDownloadedFileName(file.original_name)
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 min-[900px]:px-8 min-[900px]:py-12">
      {/* ส่วนหัว: เส้นทางนำทาง ป้ายกลุ่มสาระและระดับชั้น ชื่อสื่อ วันที่ปรับปรุง */}
      <header>
        <nav aria-label="เส้นทางนำทาง" className="text-ink-muted">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link to="/" className="text-primary underline hover:text-primary-hover">
                หน้าแรก
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link to="/search" className="text-primary underline hover:text-primary-hover">
                ค้นหาสื่อการสอน
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li>
              <Link
                to={`/search?subject=${media.subject_id}`}
                className="text-primary underline hover:text-primary-hover"
              >
                {media.subject_name}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
            <li aria-current="page" className="font-medium text-ink">
              {media.title}
            </li>
          </ol>
        </nav>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Link
            to={`/search?subject=${media.subject_id}`}
            className="inline-flex min-h-[36px] items-center rounded-full border border-border bg-sky-soft px-3.5 py-1 text-[14px] font-semibold text-navy transition-colors hover:border-primary"
          >
            {media.subject_name}
          </Link>
          {media.grades.map((grade) => (
            <Link
              key={grade.id}
              to={`/search?grade=${grade.id}`}
              title={grade.name}
              className="inline-flex min-h-[36px] items-center rounded-full border border-border bg-white px-3.5 py-1 text-[14px] font-medium text-navy transition-colors hover:border-primary"
            >
              {grade.short_name}
            </Link>
          ))}
        </div>

        <h1 className="mt-3 font-heading text-[28px] leading-[1.3] font-bold text-navy min-[900px]:text-[36px]">
          {media.title}
        </h1>

        <p className="mt-2 text-ink-muted">
          ปรับปรุงเมื่อ {formatThaiDate(media.updated_at)}
        </p>
      </header>

      {/*
        โครงสร้าง Grid ชุดเดียวไม่ซ้ำ DOM:
        - จอ < 900px: เรียงบนลงล่าง ชื่อ -> แกลเลอรี -> กล่องดาวน์โหลด -> เนื้อหา
        - จอ >= 900px: ซ้าย = แกลเลอรี + เนื้อหา, ขวา (340px) = กล่องดาวน์โหลด + ข้อมูลสื่อ
      */}
      <div
        className={`mt-8 grid grid-cols-1 gap-8 min-[900px]:grid-cols-[minmax(0,1fr)_340px] ${
          hasGallery ? 'min-[900px]:grid-rows-[auto_1fr]' : ''
        }`}
      >
        {/* แกลเลอรีภาพ (แสดงเฉพาะเมื่อมีภาพประกอบ) */}
        {hasGallery && currentImage && (
          <section
            aria-label="แกลเลอรีภาพประกอบสื่อ"
            onKeyDown={handleGalleryKeyDown}
            className="min-w-0 min-[900px]:col-start-1 min-[900px]:row-start-1"
          >
            <div className="aspect-video w-full overflow-hidden rounded-[16px] border border-border bg-sky-soft">
              {failedImageIds.has(currentImage.id) ? (
                <div className="flex h-full w-full items-center justify-center p-6 text-center text-navy">
                  ไม่สามารถแสดงภาพประกอบรายการนี้ได้
                </div>
              ) : (
                <img
                  src={apiUrl(`images/${currentImage.id}`)}
                  alt={`ภาพประกอบสื่อ ${media.title} ภาพที่ ${safeImageIndex + 1} จาก ${images.length}`}
                  onError={() => handleImageError(currentImage.id)}
                  className="h-full w-full object-contain"
                />
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p aria-live="polite" className="text-[15px] font-medium text-navy">
                ภาพที่ {safeImageIndex + 1} / {images.length}
              </p>

              {images.length > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrevImage}
                    aria-label="ดูภาพประกอบก่อนหน้า"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-[10px] border border-border bg-white px-4 font-medium text-navy transition-colors hover:border-primary hover:bg-sky-soft"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M15 18l-6-6 6-6" />
                    </svg>
                    <span>ก่อนหน้า</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNextImage}
                    aria-label="ดูภาพประกอบถัดไป"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-[10px] border border-border bg-white px-4 font-medium text-navy transition-colors hover:border-primary hover:bg-sky-soft"
                  >
                    <span>ถัดไป</span>
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      className="h-4 w-4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M9 18l6-6-6-6" />
                    </svg>
                  </button>
                </div>
              )}
            </div>

            {images.length > 1 && (
              <div
                role="list"
                aria-label="รายการภาพย่อ"
                className="mt-3 flex gap-2.5 overflow-x-auto pb-1"
              >
                {images.map((img, idx) => {
                  const isActive = idx === safeImageIndex
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      aria-label={`เลือกดูภาพที่ ${idx + 1} จาก ${images.length}`}
                      aria-current={isActive ? 'true' : undefined}
                      className={`h-[60px] w-[106px] shrink-0 overflow-hidden rounded-[10px] bg-sky-soft transition-colors ${
                        isActive
                          ? 'border-2 border-primary ring-2 ring-primary/20'
                          : 'border border-border hover:border-primary'
                      }`}
                    >
                      {failedImageIds.has(img.id) ? (
                        <span className="flex h-full w-full items-center justify-center px-1 text-[12px] text-navy">
                          ภาพ {idx + 1}
                        </span>
                      ) : (
                        <img
                          src={apiUrl(`images/${img.id}`)}
                          alt=""
                          loading="lazy"
                          onError={() => handleImageError(img.id)}
                          className="h-full w-full object-contain"
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        )}

        {/* คอลัมน์ข้าง: กล่องดาวน์โหลด ปุ่มเปิดสื่อ และข้อมูลสื่อ */}
        <aside
          aria-label="ดาวน์โหลดและข้อมูลสื่อ"
          className={`min-w-0 space-y-5 min-[900px]:col-start-2 min-[900px]:row-start-1 min-[900px]:self-start ${
            hasGallery ? 'min-[900px]:row-span-2' : ''
          }`}
        >
          {/* กล่องดาวน์โหลดและปุ่มเปิดสื่อ */}
          <section
            aria-labelledby="download-box-heading"
            className="rounded-[16px] border border-border bg-white p-5 sm:p-6"
          >
            <h2
              id="download-box-heading"
              className="font-heading text-[22px] font-bold text-navy"
            >
              ดาวน์โหลดและใช้งานสื่อ
            </h2>

            {/* ปุ่มหลักขนาดใหญ่ "ดาวน์โหลดสื่อ" ของไฟล์สื่อรายการแรก */}
            {primaryMaterial && (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => handleRequestDownload(primaryMaterial)}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-primary px-5 py-3 text-[17px] font-semibold text-white transition-colors hover:bg-primary-hover"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-5 w-5 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 19h16" />
                  </svg>
                  <span>ดาวน์โหลดสื่อ</span>
                </button>
                <div className="mt-2.5 rounded-[14px] bg-sky-soft px-3.5 py-2.5 text-[14px] text-navy">
                  <p className="font-medium break-words">{primaryMaterial.original_name}</p>
                  <p className="mt-0.5 text-ink-muted">
                    {getFileTypeLabel(primaryMaterial.original_name, primaryMaterial.mime_type)} ·{' '}
                    {formatFileSize(primaryMaterial.size_bytes)}
                  </p>
                </div>
              </div>
            )}

            {/* ปุ่มรอง "เปิดสื่อ" เฉพาะสื่อที่มีลิงก์เว็บแอปที่อนุญาต */}
            {webappUrl && (
              <div className="mt-4">
                <a
                  href={webappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[10px] border-2 border-primary bg-white px-5 py-2.5 font-semibold text-primary transition-colors hover:bg-sky-soft"
                >
                  <span>เปิดสื่อ</span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="h-4 w-4 shrink-0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M14 5h5v5M10 14L19 5M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />
                  </svg>
                </a>
                <p className="mt-2.5 rounded-[14px] border border-border bg-sky-soft p-3.5 text-[14px] text-navy">
                  คำเตือน: ลิงก์นี้จะเปิดเว็บไซต์ภายนอกในแท็บใหม่
                  โปรดอย่ากรอกรหัสผ่านหรือข้อมูลส่วนตัวใด ๆ บนเว็บไซต์ภายนอก
                </p>
              </div>
            )}

            {/* ข้อความแจ้งสถานะเมื่อเริ่มดาวน์โหลดไฟล์สำเร็จ */}
            {downloadedFileName && (
              <div
                role="status"
                aria-live="polite"
                className="mt-4 rounded-[14px] border border-primary bg-sky-soft p-4 text-[14px] text-navy"
              >
                <p className="font-semibold">เริ่มดาวน์โหลดไฟล์แล้ว</p>
                <p className="mt-1 break-words">
                  กำลังดาวน์โหลดไฟล์ &ldquo;{downloadedFileName}&rdquo; หากต้องการดาวน์โหลดอีกครั้ง
                  กรุณากดปุ่มดาวน์โหลดและยืนยันแบบฟอร์มใหม่ทุกครั้ง
                </p>
                <button
                  type="button"
                  onClick={() => setDownloadedFileName(null)}
                  className="mt-2.5 inline-flex min-h-[44px] items-center rounded-[10px] border border-primary bg-white px-4 font-medium text-primary transition-colors hover:bg-sky-soft"
                >
                  ปิดข้อความ
                </button>
              </div>
            )}

            {/* รายการไฟล์แยกตามหมวด คู่มือ / แผนการสอน / ไฟล์สื่อ */}
            {!hasAnyDownloadFile ? (
              <p className="mt-4 rounded-[14px] border border-border bg-sky-soft/60 p-4 text-[15px] text-navy">
                ยังไม่มีไฟล์สำหรับดาวน์โหลดในสื่อรายการนี้
              </p>
            ) : primaryMaterial ? (
              hasOtherFilesSection && (
                <div className="mt-5 space-y-5 border-t border-border pt-5">
                  <DownloadFileGroup
                    heading="คู่มือ"
                    files={manuals}
                    usePrimaryButton={false}
                    onSelectDownload={handleRequestDownload}
                  />
                  <DownloadFileGroup
                    heading="แผนการสอน"
                    files={lessonPlans}
                    usePrimaryButton={false}
                    onSelectDownload={handleRequestDownload}
                  />
                  <DownloadFileGroup
                    heading="ไฟล์สื่อ"
                    files={extraMaterials}
                    usePrimaryButton={false}
                    onSelectDownload={handleRequestDownload}
                  />
                </div>
              )
            ) : (
              <div className="mt-4 space-y-5">
                <DownloadFileGroup
                  heading="คู่มือ"
                  files={manuals}
                  usePrimaryButton={true}
                  onSelectDownload={handleRequestDownload}
                />
                <DownloadFileGroup
                  heading="แผนการสอน"
                  files={lessonPlans}
                  usePrimaryButton={true}
                  onSelectDownload={handleRequestDownload}
                />
              </div>
            )}

            <p className="mt-5 border-t border-border pt-4 text-[14px] text-ink-muted">
              ไม่ต้องสมัครสมาชิก · กรอกข้อมูลก่อนดาวน์โหลดทุกครั้ง
            </p>
          </section>

          {/* ข้อมูลสื่อ */}
          <section
            aria-labelledby="media-meta-heading"
            className="rounded-[16px] border border-border bg-white p-5 sm:p-6"
          >
            <h2
              id="media-meta-heading"
              className="font-heading text-[20px] font-bold text-navy"
            >
              ข้อมูลสื่อ
            </h2>
            <dl className="mt-4 divide-y divide-border text-[15px]">
              <div className="flex items-start justify-between gap-4 py-2.5 first:pt-0">
                <dt className="shrink-0 text-ink-muted">กลุ่มสาระ</dt>
                <dd className="text-right font-medium text-ink">
                  <Link
                    to={`/search?subject=${media.subject_id}`}
                    className="text-primary underline hover:text-primary-hover"
                  >
                    {media.subject_name}
                  </Link>
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-ink-muted">ระดับชั้น</dt>
                <dd className="text-right font-medium text-ink">
                  {media.grades.length > 0
                    ? media.grades.map((g) => g.short_name).join(', ')
                    : 'ไม่ระบุ'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-ink-muted">วันที่ปรับปรุง</dt>
                <dd className="text-right font-medium text-ink">
                  {formatThaiDate(media.updated_at)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-4 py-2.5 last:pb-0">
                <dt className="shrink-0 text-ink-muted">จำนวนไฟล์</dt>
                <dd className="text-right font-medium text-ink">
                  {media.files.length.toLocaleString('th-TH')} ไฟล์
                </dd>
              </div>
            </dl>
          </section>

          {/* สัญญาอนุญาตใช้งานสื่อ Creative Commons (CC BY-NC 4.0) */}
          <CreativeCommonsNotice mediaTitle={media.title} />
        </aside>

        {/* เนื้อหาหลัก: สาระสำคัญ คำแนะนำก่อนใช้ วิธีใช้ วิดีโอสาธิต (ส่วนที่ไม่มีข้อมูลไม่ต้องแสดง) */}
        <div
          className={`min-w-0 space-y-6 min-[900px]:col-start-1 min-[900px]:self-start ${
            hasGallery ? 'min-[900px]:row-start-2' : 'min-[900px]:row-start-1'
          }`}
        >
          {summaryText !== '' && (
            <section
              aria-labelledby="media-summary-heading"
              className="rounded-[16px] border border-border bg-white p-6 sm:p-8"
            >
              <h2
                id="media-summary-heading"
                className="font-heading text-[24px] font-bold text-navy min-[900px]:text-[30px]"
              >
                สาระสำคัญ
              </h2>
              <p className="mt-3 whitespace-pre-line text-ink">{summaryText}</p>
            </section>
          )}

          {precautionsText !== '' && (
            <section
              aria-labelledby="media-precautions-heading"
              className="rounded-[16px] border border-border bg-white p-6 sm:p-8"
            >
              <h2
                id="media-precautions-heading"
                className="font-heading text-[24px] font-bold text-navy min-[900px]:text-[30px]"
              >
                คำแนะนำก่อนใช้
              </h2>
              <p className="mt-3 whitespace-pre-line text-ink">{precautionsText}</p>
            </section>
          )}

          {howToUseText !== '' && (
            <section
              aria-labelledby="media-howto-heading"
              className="rounded-[16px] border border-border bg-white p-6 sm:p-8"
            >
              <h2
                id="media-howto-heading"
                className="font-heading text-[24px] font-bold text-navy min-[900px]:text-[30px]"
              >
                วิธีใช้
              </h2>
              <p className="mt-3 whitespace-pre-line text-ink">{howToUseText}</p>
            </section>
          )}

          {youtubeVideoId && (
            <section
              aria-labelledby="media-video-heading"
              className="rounded-[16px] border border-border bg-white p-6 sm:p-8"
            >
              <h2
                id="media-video-heading"
                className="font-heading text-[24px] font-bold text-navy min-[900px]:text-[30px]"
              >
                วิดีโอสาธิต
              </h2>
              <div className="mt-4 aspect-video w-full overflow-hidden rounded-[14px] border border-border bg-sky-soft">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${youtubeVideoId}?rel=0`}
                  title={`วิดีโอสาธิต: ${media.title}`}
                  loading="lazy"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              </div>
            </section>
          )}

          {!hasGallery && !hasTextOrVideoContent && (
            <div className="rounded-[16px] border border-border bg-white p-6 text-ink-muted sm:p-8">
              ยังไม่มีรายละเอียดเนื้อหาเพิ่มเติมสำหรับสื่อรายการนี้
              สามารถตรวจสอบไฟล์ดาวน์โหลดหรือปุ่มเปิดสื่อได้จากแผงด้านข้าง
            </div>
          )}
        </div>
      </div>

      {selectedDownloadFile && (
        <DownloadConsentModal
          mediaId={media.id}
          mediaTitle={media.title}
          file={selectedDownloadFile}
          onClose={() => setSelectedDownloadFile(null)}
          onDownloadStarted={handleDownloadStarted}
        />
      )}
    </div>
  )
}
