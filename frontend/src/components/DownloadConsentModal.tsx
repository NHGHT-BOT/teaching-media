import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ApiError,
  apiUrl,
  fetchPublicGrades,
  fetchPublicSubjects,
  requestDownloadToken,
  type PublicDownloadableFileKind,
  type PublicGrade,
  type PublicMediaDownloadFile,
  type PublicSubject,
} from '../lib/api'
import { formatFileSize, getFileTypeLabel } from '../lib/format'

const PROFILE_STORAGE_KEY = 'tm_downloader_profile_v1'

type RememberedDownloaderProfile = {
  downloader_name: string
  school_name: string
  interested_subject_id: number | null
  grade_ids: number[]
}

type FieldErrors = Partial<
  Record<
    'downloader_name' | 'school_name' | 'interested_subject_id' | 'grade_ids' | 'consent',
    string
  >
>

type DownloadConsentModalProps = {
  mediaId: number
  mediaTitle: string
  file: PublicMediaDownloadFile
  onClose: () => void
  onDownloadStarted: (file: PublicMediaDownloadFile) => void
}

const KIND_LABELS: Record<PublicDownloadableFileKind, string> = {
  material: 'ไฟล์สื่อ',
  manual: 'คู่มือ',
  lesson_plan: 'แผนการสอน',
}

function readRememberedProfile(): RememberedDownloaderProfile | null {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const obj = parsed as Record<string, unknown>

    const downloaderName =
      typeof obj.downloader_name === 'string' ? obj.downloader_name.slice(0, 150) : ''
    const schoolName = typeof obj.school_name === 'string' ? obj.school_name.slice(0, 200) : ''
    const subjectId =
      typeof obj.interested_subject_id === 'number' &&
      Number.isInteger(obj.interested_subject_id) &&
      obj.interested_subject_id > 0
        ? obj.interested_subject_id
        : null
    const gradeIds = Array.isArray(obj.grade_ids)
      ? Array.from(
          new Set(
            obj.grade_ids.filter(
              (item): item is number =>
                typeof item === 'number' && Number.isInteger(item) && item > 0,
            ),
          ),
        )
      : []

    return {
      downloader_name: downloaderName,
      school_name: schoolName,
      interested_subject_id: subjectId,
      grade_ids: gradeIds,
    }
  } catch {
    return null
  }
}

function saveRememberedProfile(profile: {
  downloader_name: string
  school_name: string
  interested_subject_id: number
  grade_ids: number[]
}): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile))
  } catch {
    // ละเว้นกรณีเบราว์เซอร์บล็อก localStorage
  }
}

function clearRememberedProfile(): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.removeItem(PROFILE_STORAGE_KEY)
  } catch {
    // ละเว้นกรณีเบราว์เซอร์บล็อก localStorage
  }
}

function triggerFileDownload(token: string): void {
  const anchor = document.createElement('a')
  anchor.href = apiUrl(`files/${encodeURIComponent(token)}`)
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    'a[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(', ')
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (el) => el.offsetParent !== null || el === document.activeElement,
  )
}

export default function DownloadConsentModal({
  mediaId,
  mediaTitle,
  file,
  onClose,
  onDownloadStarted,
}: DownloadConsentModalProps) {
  const headingId = useId()
  const descId = useId()
  const nameId = useId()
  const schoolId = useId()
  const subjectId = useId()
  const consentId = useId()
  const nameErrId = useId()
  const schoolErrId = useId()
  const subjectErrId = useId()
  const gradesErrId = useId()
  const consentErrId = useId()

  const dialogRef = useRef<HTMLDivElement | null>(null)
  const nameInputRef = useRef<HTMLInputElement | null>(null)
  const schoolInputRef = useRef<HTMLInputElement | null>(null)
  const subjectSelectRef = useRef<HTMLSelectElement | null>(null)
  const firstGradeRef = useRef<HTMLInputElement | null>(null)
  const consentCheckboxRef = useRef<HTMLInputElement | null>(null)

  const [subjects, setSubjects] = useState<PublicSubject[]>([])
  const [grades, setGrades] = useState<PublicGrade[]>([])
  const [optionsLoading, setOptionsLoading] = useState(true)
  const [optionsError, setOptionsError] = useState<string | null>(null)
  const [optionsRetryTick, setOptionsRetryTick] = useState(0)

  const [downloaderName, setDownloaderName] = useState('')
  const [schoolName, setSchoolName] = useState('')
  const [interestedSubjectId, setInterestedSubjectId] = useState('')
  const [selectedGradeIds, setSelectedGradeIds] = useState<number[]>([])
  // ช่องยินยอมต้องไม่ติ๊กไว้ล่วงหน้าทุกครั้งที่เปิดฟอร์ม
  const [consent, setConsent] = useState(false)

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [clearNotice, setClearNotice] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [hadRememberedValues, setHadRememberedValues] = useState(false)

  // เติมค่าจากเบราว์เซอร์เมื่อเปิดกล่อง และโหลดรายการกลุ่มสาระ/ระดับชั้นที่เปิดใช้
  useEffect(() => {
    let active = true
    const remembered = readRememberedProfile()

    if (remembered) {
      setDownloaderName(remembered.downloader_name)
      setSchoolName(remembered.school_name)
      setHadRememberedValues(
        remembered.downloader_name.trim() !== '' ||
          remembered.school_name.trim() !== '' ||
          remembered.interested_subject_id !== null ||
          remembered.grade_ids.length > 0,
      )
    }
    setConsent(false)
    setOptionsLoading(true)
    setOptionsError(null)

    Promise.all([fetchPublicSubjects(), fetchPublicGrades()])
      .then(([subjectList, gradeList]) => {
        if (!active) return
        setSubjects(subjectList)
        setGrades(gradeList)

        if (remembered) {
          const activeSubjectIds = new Set(subjectList.map((s) => s.id))
          if (
            remembered.interested_subject_id !== null &&
            activeSubjectIds.has(remembered.interested_subject_id)
          ) {
            setInterestedSubjectId(String(remembered.interested_subject_id))
          } else {
            setInterestedSubjectId('')
          }

          const activeGradeIds = new Set(gradeList.map((g) => g.id))
          setSelectedGradeIds(remembered.grade_ids.filter((id) => activeGradeIds.has(id)))
        }
      })
      .catch((err: unknown) => {
        if (!active) return
        setOptionsError(
          err instanceof ApiError
            ? err.message
            : 'ไม่สามารถโหลดรายการกลุ่มสาระและระดับชั้นได้ กรุณาลองใหม่อีกครั้ง',
        )
      })
      .finally(() => {
        if (active) {
          setOptionsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [optionsRetryTick])

  // ล็อก scroll พื้นหลัง และคืนโฟกัสกลับปุ่มเดิมเมื่อปิด
  useEffect(() => {
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const focusTimer = window.setTimeout(() => {
      if (nameInputRef.current) {
        nameInputRef.current.focus()
      } else {
        dialogRef.current?.focus()
      }
    }, 0)

    return () => {
      window.clearTimeout(focusTimer)
      document.body.style.overflow = previousOverflow
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus()
      }
    }
  }, [])

  // จัดการปุ่ม Esc และ Focus Trap (Tab / Shift+Tab)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (!submitting) {
          e.preventDefault()
          onClose()
        }
        return
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = getFocusableElements(dialogRef.current)
        if (focusables.length === 0) {
          e.preventDefault()
          return
        }
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        const current = document.activeElement

        if (e.shiftKey) {
          if (current === first || !dialogRef.current.contains(current)) {
            e.preventDefault()
            last.focus()
          }
        } else if (current === last || !dialogRef.current.contains(current)) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose, submitting])

  const handleToggleGrade = useCallback((gradeId: number) => {
    setSelectedGradeIds((prev) =>
      prev.includes(gradeId) ? prev.filter((id) => id !== gradeId) : [...prev, gradeId],
    )
    setFieldErrors((prev) => (prev.grade_ids ? { ...prev, grade_ids: undefined } : prev))
    setClearNotice(null)
  }, [])

  function handleClearSavedValues() {
    clearRememberedProfile()
    setDownloaderName('')
    setSchoolName('')
    setInterestedSubjectId('')
    setSelectedGradeIds([])
    setConsent(false)
    setFieldErrors({})
    setSubmitError(null)
    setHadRememberedValues(false)
    setClearNotice('ล้างข้อมูลที่จำไว้ในเบราว์เซอร์เรียบร้อยแล้ว')
    nameInputRef.current?.focus()
  }

  function focusFirstInvalidField(errors: FieldErrors) {
    if (errors.downloader_name) {
      nameInputRef.current?.focus()
    } else if (errors.school_name) {
      schoolInputRef.current?.focus()
    } else if (errors.interested_subject_id) {
      subjectSelectRef.current?.focus()
    } else if (errors.grade_ids) {
      firstGradeRef.current?.focus()
    } else if (errors.consent) {
      consentCheckboxRef.current?.focus()
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (submitting) return

    setSubmitError(null)
    setClearNotice(null)

    const trimmedName = downloaderName.trim()
    const trimmedSchool = schoolName.trim()
    const parsedSubjectId = Number(interestedSubjectId)

    const nextErrors: FieldErrors = {}
    if (trimmedName === '') {
      nextErrors.downloader_name = 'กรุณากรอกชื่อผู้ใช้'
    } else if (trimmedName.length > 150) {
      nextErrors.downloader_name = 'ชื่อผู้ใช้ต้องยาวไม่เกิน 150 ตัวอักษร'
    }

    if (trimmedSchool === '') {
      nextErrors.school_name = 'กรุณากรอกชื่อสถานศึกษา'
    } else if (trimmedSchool.length > 200) {
      nextErrors.school_name = 'ชื่อสถานศึกษาต้องยาวไม่เกิน 200 ตัวอักษร'
    }

    if (!Number.isInteger(parsedSubjectId) || parsedSubjectId <= 0) {
      nextErrors.interested_subject_id = 'กรุณาเลือกวิชาที่สนใจ'
    }

    if (selectedGradeIds.length === 0) {
      nextErrors.grade_ids = 'กรุณาเลือกช่วงชั้นที่สอนอย่างน้อย 1 ชั้น'
    }

    if (!consent) {
      nextErrors.consent = 'กรุณาทำเครื่องหมายยินยอมก่อนดาวน์โหลดไฟล์'
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors)
      focusFirstInvalidField(nextErrors)
      return
    }

    setFieldErrors({})
    setSubmitting(true)

    try {
      const result = await requestDownloadToken({
        media_id: mediaId,
        file_id: file.id,
        downloader_name: trimmedName,
        school_name: trimmedSchool,
        interested_subject_id: parsedSubjectId,
        grade_ids: selectedGradeIds,
        consent: true,
      })

      saveRememberedProfile({
        downloader_name: trimmedName,
        school_name: trimmedSchool,
        interested_subject_id: parsedSubjectId,
        grade_ids: selectedGradeIds,
      })

      triggerFileDownload(result.token)
      onDownloadStarted(file)
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) {
          const mapped: FieldErrors = {
            downloader_name: err.fieldErrors.downloader_name,
            school_name: err.fieldErrors.school_name,
            interested_subject_id: err.fieldErrors.interested_subject_id,
            grade_ids: err.fieldErrors.grade_ids,
            consent: err.fieldErrors.consent,
          }
          setFieldErrors(mapped)
          focusFirstInvalidField(mapped)
        }
        setSubmitError(err.message)
      } else {
        setSubmitError('ไม่สามารถเตรียมไฟล์ดาวน์โหลดได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const fileTypeLabel = getFileTypeLabel(file.original_name, file.mime_type)
  const fileSizeLabel = formatFileSize(file.size_bytes)
  const fileKindLabel = KIND_LABELS[file.kind]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/55 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose()
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-describedby={descId}
        tabIndex={-1}
        className="flex h-full w-full flex-col overflow-hidden bg-white sm:h-auto sm:max-h-[90vh] sm:max-w-[580px] sm:rounded-[16px] sm:border sm:border-border"
      >
        {/* ส่วนหัวกล่อง */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2
              id={headingId}
              className="font-heading text-[22px] leading-[1.3] font-bold text-navy sm:text-[24px]"
            >
              กรอกข้อมูลก่อนดาวน์โหลด
            </h2>
            <p id={descId} className="mt-1 text-[14px] text-ink-muted">
              กรุณากรอกข้อมูลและยืนยันความยินยอมก่อนดาวน์โหลดทุกครั้ง
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="ปิดหน้าต่างแบบฟอร์มดาวน์โหลด"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[10px] border border-border bg-white text-navy transition-colors hover:border-primary hover:bg-sky-soft disabled:cursor-not-allowed disabled:opacity-50"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* เนื้อหาฟอร์ม (เลื่อนได้เมื่อจอเล็กหรือซูม 200%) */}
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {/* ข้อมูลไฟล์ที่กำลังจะดาวน์โหลด */}
          <div className="rounded-[14px] border border-border bg-sky-soft p-4 text-navy">
            <p className="text-[13px] font-medium text-ink-muted">ไฟล์ที่เลือกจากสื่อ: {mediaTitle}</p>
            <p className="mt-1 font-semibold break-words text-navy">{file.original_name}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[14px]">
              <span className="inline-block rounded-full border border-border bg-white px-2.5 py-0.5 font-medium text-navy">
                {fileKindLabel}
              </span>
              <span className="inline-block rounded-full border border-border bg-white px-2.5 py-0.5 font-semibold text-navy">
                {fileTypeLabel}
              </span>
              <span className="text-ink-muted">{fileSizeLabel}</span>
            </div>
          </div>

          {hadRememberedValues && !clearNotice && (
            <p className="mt-4 text-[14px] text-ink-muted">
              ระบบเติมข้อมูลเดิมที่จำไว้ในเบราว์เซอร์ให้แล้ว คุณสามารถแก้ไขหรือกด
              &ldquo;ล้างค่าที่จำไว้&rdquo; ได้ด้านล่าง และต้องติ๊กยืนยันความยินยอมเองทุกครั้ง
            </p>
          )}

          {clearNotice && (
            <div
              role="status"
              aria-live="polite"
              className="mt-4 rounded-[12px] border border-border bg-sky-soft px-4 py-3 text-[14px] font-medium text-navy"
            >
              {clearNotice}
            </div>
          )}

          {optionsLoading ? (
            <div
              role="status"
              className="mt-6 rounded-[14px] border border-border bg-white p-6 text-center text-ink-muted"
            >
              กำลังโหลดรายการกลุ่มสาระและระดับชั้น...
            </div>
          ) : optionsError ? (
            <div
              role="alert"
              className="mt-6 rounded-[14px] border border-danger bg-white p-5"
            >
              <p className="font-medium text-danger">เกิดข้อผิดพลาด: {optionsError}</p>
              <button
                type="button"
                onClick={() => setOptionsRetryTick((prev) => prev + 1)}
                className="mt-3 inline-flex min-h-[44px] items-center rounded-[10px] bg-primary px-4 font-medium text-white transition-colors hover:bg-primary-hover"
              >
                ลองโหลดรายการใหม่
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
              {submitError && (
                <div
                  role="alert"
                  className="rounded-[12px] border border-danger bg-white px-4 py-3 text-[15px] font-medium text-danger"
                >
                  ข้อผิดพลาด: {submitError}
                </div>
              )}

              {/* ชื่อผู้ใช้ */}
              <div>
                <label htmlFor={nameId} className="block font-medium text-navy">
                  ชื่อผู้ใช้ <span className="text-danger" aria-hidden="true">*</span>
                </label>
                <input
                  ref={nameInputRef}
                  id={nameId}
                  name="downloader_name"
                  type="text"
                  autoComplete="name"
                  maxLength={150}
                  required
                  value={downloaderName}
                  onChange={(e) => {
                    setDownloaderName(e.target.value)
                    setClearNotice(null)
                    if (fieldErrors.downloader_name) {
                      setFieldErrors((prev) => ({ ...prev, downloader_name: undefined }))
                    }
                  }}
                  placeholder="เช่น นางสาวสมใจ ใจดี"
                  aria-invalid={fieldErrors.downloader_name ? 'true' : undefined}
                  aria-describedby={fieldErrors.downloader_name ? nameErrId : undefined}
                  className={`mt-1.5 min-h-[44px] w-full rounded-[10px] border bg-white px-3.5 py-2.5 text-ink placeholder:text-ink-muted/70 ${
                    fieldErrors.downloader_name ? 'border-danger' : 'border-input-border'
                  }`}
                />
                {fieldErrors.downloader_name && (
                  <p id={nameErrId} role="alert" className="mt-1.5 text-[14px] font-medium text-danger">
                    ข้อผิดพลาด: {fieldErrors.downloader_name}
                  </p>
                )}
              </div>

              {/* สถานศึกษา */}
              <div>
                <label htmlFor={schoolId} className="block font-medium text-navy">
                  สถานศึกษา <span className="text-danger" aria-hidden="true">*</span>
                </label>
                <input
                  ref={schoolInputRef}
                  id={schoolId}
                  name="school_name"
                  type="text"
                  autoComplete="organization"
                  maxLength={200}
                  required
                  value={schoolName}
                  onChange={(e) => {
                    setSchoolName(e.target.value)
                    setClearNotice(null)
                    if (fieldErrors.school_name) {
                      setFieldErrors((prev) => ({ ...prev, school_name: undefined }))
                    }
                  }}
                  placeholder="เช่น โรงเรียนอนุบาลลพบุรี หรือหน่วยงาน/บุคคลทั่วไป"
                  aria-invalid={fieldErrors.school_name ? 'true' : undefined}
                  aria-describedby={fieldErrors.school_name ? schoolErrId : undefined}
                  className={`mt-1.5 min-h-[44px] w-full rounded-[10px] border bg-white px-3.5 py-2.5 text-ink placeholder:text-ink-muted/70 ${
                    fieldErrors.school_name ? 'border-danger' : 'border-input-border'
                  }`}
                />
                {fieldErrors.school_name && (
                  <p id={schoolErrId} role="alert" className="mt-1.5 text-[14px] font-medium text-danger">
                    ข้อผิดพลาด: {fieldErrors.school_name}
                  </p>
                )}
              </div>

              {/* วิชาที่สนใจ */}
              <div>
                <label htmlFor={subjectId} className="block font-medium text-navy">
                  วิชาที่สนใจ <span className="text-danger" aria-hidden="true">*</span>
                </label>
                <select
                  ref={subjectSelectRef}
                  id={subjectId}
                  name="interested_subject_id"
                  required
                  value={interestedSubjectId}
                  onChange={(e) => {
                    setInterestedSubjectId(e.target.value)
                    setClearNotice(null)
                    if (fieldErrors.interested_subject_id) {
                      setFieldErrors((prev) => ({ ...prev, interested_subject_id: undefined }))
                    }
                  }}
                  aria-invalid={fieldErrors.interested_subject_id ? 'true' : undefined}
                  aria-describedby={fieldErrors.interested_subject_id ? subjectErrId : undefined}
                  className={`mt-1.5 min-h-[44px] w-full rounded-[10px] border bg-white px-3.5 py-2.5 text-ink ${
                    fieldErrors.interested_subject_id ? 'border-danger' : 'border-input-border'
                  }`}
                >
                  <option value="">-- เลือกกลุ่มสาระวิชาที่สนใจ --</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </select>
                {fieldErrors.interested_subject_id && (
                  <p id={subjectErrId} role="alert" className="mt-1.5 text-[14px] font-medium text-danger">
                    ข้อผิดพลาด: {fieldErrors.interested_subject_id}
                  </p>
                )}
              </div>

              {/* ช่วงชั้นที่สอน (เลือกได้หลายชั้น) */}
              <fieldset
                aria-invalid={fieldErrors.grade_ids ? 'true' : undefined}
                aria-describedby={fieldErrors.grade_ids ? gradesErrId : undefined}
              >
                <legend className="block font-medium text-navy">
                  ช่วงชั้นที่สอน (เลือกได้หลายชั้น){' '}
                  <span className="text-danger" aria-hidden="true">*</span>
                </legend>
                {grades.length === 0 ? (
                  <p className="mt-2 text-[14px] text-ink-muted">ไม่พบรายการระดับชั้นที่เปิดใช้งาน</p>
                ) : (
                  <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {grades.map((grade, index) => {
                      const checked = selectedGradeIds.includes(grade.id)
                      return (
                        <label
                          key={grade.id}
                          className={`flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-[10px] border px-3 py-2 transition-colors ${
                            checked
                              ? 'border-primary bg-sky-soft font-medium text-navy'
                              : fieldErrors.grade_ids
                                ? 'border-danger bg-white text-ink hover:bg-sky-soft/50'
                                : 'border-input-border bg-white text-ink hover:border-primary hover:bg-sky-soft/50'
                          }`}
                        >
                          <input
                            ref={index === 0 ? firstGradeRef : undefined}
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleGrade(grade.id)}
                            className="h-5 w-5 shrink-0 accent-primary"
                          />
                          <span className="text-[15px] leading-tight">
                            <span className="font-semibold">{grade.short_name}</span>
                            <span className="sr-only"> ({grade.name})</span>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                )}
                {fieldErrors.grade_ids && (
                  <p id={gradesErrId} role="alert" className="mt-1.5 text-[14px] font-medium text-danger">
                    ข้อผิดพลาด: {fieldErrors.grade_ids}
                  </p>
                )}
              </fieldset>

              {/* ช่องยินยอม (ไม่ติ๊กไว้ล่วงหน้า) */}
              <div
                className={`rounded-[14px] border p-4 ${
                  fieldErrors.consent ? 'border-danger bg-white' : 'border-border bg-sky-soft/60'
                }`}
              >
                <label htmlFor={consentId} className="flex cursor-pointer items-start gap-3">
                  <input
                    ref={consentCheckboxRef}
                    id={consentId}
                    name="consent"
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => {
                      setConsent(e.target.checked)
                      if (fieldErrors.consent) {
                        setFieldErrors((prev) => ({ ...prev, consent: undefined }))
                      }
                    }}
                    aria-invalid={fieldErrors.consent ? 'true' : undefined}
                    aria-describedby={fieldErrors.consent ? consentErrId : undefined}
                    className="mt-1 h-5 w-5 shrink-0 accent-primary"
                  />
                  <span className="text-[15px] leading-[1.6] text-navy">
                    ข้าพเจ้ายินยอมให้จัดเก็บและใช้ข้อมูลข้างต้นเพื่อสรุปสถิติและพัฒนาสื่อการเรียนการสอน
                    ตาม{' '}
                    <Link
                      to="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-primary underline hover:text-primary-hover"
                    >
                      ประกาศความเป็นส่วนตัว
                    </Link>
                    <span className="text-danger" aria-hidden="true"> *</span>
                  </span>
                </label>
                {fieldErrors.consent && (
                  <p id={consentErrId} role="alert" className="mt-2 text-[14px] font-medium text-danger">
                    ข้อผิดพลาด: {fieldErrors.consent}
                  </p>
                )}
              </div>

              {/* ปุ่มการทำงาน: ยืนยัน ยกเลิก และล้างค่าที่จำไว้ */}
              <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={handleClearSavedValues}
                  disabled={submitting}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-border bg-white px-4 text-[15px] font-medium text-ink-muted transition-colors hover:border-primary hover:bg-sky-soft hover:text-navy disabled:cursor-not-allowed disabled:opacity-50"
                >
                  ล้างค่าที่จำไว้
                </button>

                <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={submitting}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-primary bg-white px-5 font-medium text-primary transition-colors hover:bg-sky-soft disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] bg-primary px-6 font-semibold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? 'กำลังเตรียมไฟล์ดาวน์โหลด...' : 'ยืนยันและดาวน์โหลด'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
