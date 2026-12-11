import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { PublicSubject } from '../lib/api'
import { getSubjectInitial } from '../lib/format'

type SubjectTone = 'primary' | 'navy' | 'sky'

type SubjectIconKey =
  | 'thai'
  | 'math'
  | 'science'
  | 'social'
  | 'health'
  | 'art'
  | 'career'
  | 'foreign'
  | 'computing'

type SubjectPreset = {
  icon: SubjectIconKey
  tone: SubjectTone
  defaultDescription?: string
}

const TONE_CLASSES: Record<SubjectTone, string> = {
  primary: 'bg-primary text-white',
  navy: 'bg-navy text-sky',
  sky: 'bg-sky text-navy',
}

const SUBJECT_PRESETS: Record<string, SubjectPreset> = {
  ภาษาไทย: {
    icon: 'thai',
    tone: 'primary',
    defaultDescription: 'การอ่าน การเขียน การฟัง การดูและการพูด วรรณคดีและวรรณกรรม',
  },
  คณิตศาสตร์: {
    icon: 'math',
    tone: 'navy',
    defaultDescription: 'จำนวนและพีชคณิต การวัดและเรขาคณิต',
  },
  วิทยาศาสตร์และเทคโนโลยี: {
    icon: 'science',
    tone: 'sky',
    defaultDescription: 'วิทยาศาสตร์ชีวภาพ กายภาพ โลกและอวกาศ และเทคโนโลยี',
  },
  'สังคมศึกษา ศาสนา และวัฒนธรรม': {
    icon: 'social',
    tone: 'primary',
    defaultDescription: 'รวมสาระภูมิศาสตร์ ศาสนา หน้าที่พลเมือง และวัฒนธรรม',
  },
  สุขศึกษาและพลศึกษา: {
    icon: 'health',
    tone: 'navy',
    defaultDescription: 'การเจริญเติบโต สุขภาพกาย สุขภาพจิต และการออกกำลังกาย',
  },
  ศิลปะ: {
    icon: 'art',
    tone: 'sky',
    defaultDescription: 'ทัศนศิลป์ ดนตรี และนาฏศิลป์',
  },
  การงานอาชีพ: {
    icon: 'career',
    tone: 'primary',
    defaultDescription: 'ทักษะการดำรงชีวิต งานประดิษฐ์ และพื้นฐานอาชีพ',
  },
  ภาษาต่างประเทศ: {
    icon: 'foreign',
    tone: 'navy',
    defaultDescription: 'การสื่อสาร คำศัพท์ และโครงสร้างภาษา เช่น ภาษาอังกฤษ',
  },
  วิทยาการคำนวณ: {
    icon: 'computing',
    tone: 'sky',
    defaultDescription: 'หมวดเพิ่มเติมสำหรับสื่อด้านวิทยาการคำนวณและการคิดเชิงคำนวณ',
  },
}

function resolvePreset(name: string): SubjectPreset | null {
  const trimmed = name.trim()
  if (trimmed in SUBJECT_PRESETS) {
    return SUBJECT_PRESETS[trimmed]
  }
  return null
}

function renderSubjectIcon(icon: SubjectIconKey, variant: 'badge' | 'watermark'): ReactNode {
  const className =
    variant === 'badge'
      ? 'h-[26px] w-[26px]'
      : 'pointer-events-none absolute -right-2.5 -bottom-3.5 h-[82px] w-[82px] text-primary opacity-[0.065] transition-opacity group-hover:opacity-10'
  const strokeWidth = variant === 'badge' ? 1.9 : 1.4

  switch (icon) {
    case 'thai':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <path d="M2 5.5A2.5 2.5 0 0 1 4.5 3H12v18H4.5A2.5 2.5 0 0 1 2 18.5v-13Z" />
          <path d="M22 5.5A2.5 2.5 0 0 0 19.5 3H12v18h7.5a2.5 2.5 0 0 0 2.5-2.5v-13Z" />
          {variant === 'badge' && <path d="M6 8h3M6 12h3M15 8h3M15 12h3" />}
        </svg>
      )
    case 'math':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <path d="M12 3v18M3 12h18" />
          {variant === 'badge' && (
            <>
              <path d="M6.5 7.5h3M8 6v3" />
              <path d="M15 7.5h3" />
              <path d="m6.7 15.2 2.6 2.6m0-2.6-2.6 2.6" />
              <path d="M15 16.5h3" />
              <circle cx="16.5" cy="14.4" r="0.6" fill="currentColor" stroke="none" />
              <circle cx="16.5" cy="18.6" r="0.6" fill="currentColor" stroke="none" />
            </>
          )}
        </svg>
      )
    case 'science':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <path d="M9 3h6M10 3v5.4L4.8 17.6A2 2 0 0 0 6.5 20.5h11a2 2 0 0 0 1.7-2.9L14 8.4V3" />
          {variant === 'badge' && (
            <>
              <path d="M7.2 14.5h9.6" />
              <circle cx="10.5" cy="17.5" r="0.9" fill="currentColor" stroke="none" />
              <circle cx="14" cy="16.8" r="0.7" fill="currentColor" stroke="none" />
            </>
          )}
        </svg>
      )
    case 'social':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M3.6 9h16.8M3.6 15h16.8" />
          {variant === 'badge' && <path d="M12 3a13 13 0 0 0 0 18M12 3a13 13 0 0 1 0 18" />}
        </svg>
      )
    case 'health':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <path d="M19.5 12.6 12 20l-7.5-7.4a5 5 0 0 1 7.5-6.5 5 5 0 0 1 7.5 6.5Z" />
          {variant === 'badge' && <path d="M7.5 12h2.3l1.3-2.6 2 5 1.3-2.4h2.1" />}
        </svg>
      )
    case 'art':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <path d="M12 3a9 9 0 0 0 0 18h1.6a2.4 2.4 0 0 0 1.8-4 2.2 2.2 0 0 1 1.7-3.6H18a3 3 0 0 0 3-3A7.4 7.4 0 0 0 12 3Z" />
          {variant === 'badge' && (
            <>
              <circle cx="8.2" cy="10.2" r="1" fill="currentColor" stroke="none" />
              <circle cx="11.5" cy="7.5" r="1" fill="currentColor" stroke="none" />
              <circle cx="15.5" cy="8.8" r="1" fill="currentColor" stroke="none" />
              <circle cx="8.5" cy="14.5" r="1" fill="currentColor" stroke="none" />
            </>
          )}
        </svg>
      )
    case 'career':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17a1.8 1.8 0 1 0 2.5 2.5l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.1 2.1-2.5-2.5 2.1-2.1Z" />
          {variant === 'badge' && <path d="M15 15l4.5 4.5" />}
        </svg>
      )
    case 'foreign':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h9A2.5 2.5 0 0 1 18 5.5v6a2.5 2.5 0 0 1-2.5 2.5H9l-4 3v-3.2A2.4 2.4 0 0 1 4 11.5v-6Z" />
          {variant === 'badge' && (
            <>
              <path d="M8.5 10.5 11 5.8l2.5 4.7M9.3 9h3.4" />
              <path d="M18 9h.5A2.5 2.5 0 0 1 21 11.5v5a2.5 2.5 0 0 1-2.5 2.5H17v2l-3-2h-2.5" />
            </>
          )}
        </svg>
      )
    case 'computing':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
        >
          <rect x="3" y="4" width="18" height="13" rx="2.5" />
          {variant === 'badge' && <path d="M8 20h8M12 17v3" />}
          <path d="m9.5 8.5-2.2 2 2.2 2M14.5 8.5l2.2 2-2.2 2" />
          {variant === 'badge' && <path d="M12.7 8l-1.4 5" />}
        </svg>
      )
  }
}

type SubjectCardProps = {
  subject: PublicSubject
}

export default function SubjectCard({ subject }: SubjectCardProps) {
  const preset = resolvePreset(subject.name)
  const description = subject.description?.trim() || preset?.defaultDescription || null

  return (
    <Link
      to={`/search?subject=${subject.id}`}
      className="group relative flex min-h-[92px] items-center gap-4 overflow-hidden rounded-[16px] border border-border bg-white px-[18px] py-4 transition-colors hover:border-primary"
    >
      {preset ? (
        <span
          aria-hidden="true"
          className={`relative z-10 flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[14px] ${TONE_CLASSES[preset.tone]}`}
        >
          {renderSubjectIcon(preset.icon, 'badge')}
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="relative z-10 flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[14px] border-[1.5px] border-sky bg-sky-soft font-heading text-[22px] font-bold text-navy"
        >
          {getSubjectInitial(subject.name)}
        </span>
      )}

      <span className="relative z-10 min-w-0 flex-1">
        <span className="block text-[17px] leading-[1.35] font-semibold text-navy transition-colors group-hover:text-primary">
          {subject.name}
        </span>
        {description && (
          <span className="mt-1 line-clamp-1 text-[14px] leading-[1.45] text-ink-muted">
            {description}
          </span>
        )}
      </span>

      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="relative z-10 h-5 w-5 shrink-0 text-border transition-all group-hover:translate-x-0.5 group-hover:text-primary"
      >
        <path d="m9 6 6 6-6 6" />
      </svg>

      {preset && renderSubjectIcon(preset.icon, 'watermark')}
    </Link>
  )
}
