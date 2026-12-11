import { SITE_CONTENT } from '../content/siteContent'

type CreativeCommonsNoticeProps = {
  mediaTitle?: string
}

function CcByNcBadgeSvg() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 118 42"
      className="h-[38px] w-[106px] shrink-0"
      fill="none"
    >
      {/* กรอบป้ายมาตรฐานโทนกรมท่าตาม DESIGN.md */}
      <rect x="0.75" y="0.75" width="116.5" height="40.5" rx="7.25" fill="#0B3A5E" stroke="#0B3A5E" strokeWidth="1.5" />
      <rect x="2" y="2" width="114" height="26.5" rx="5.5" fill="#FFFFFF" />

      {/* 1. สัญลักษณ์ CC */}
      <g transform="translate(8, 5.2)">
        <circle cx="10" cy="10" r="8.6" stroke="#0B3A5E" strokeWidth="1.8" />
        <path
          d="M9.1 8.1a2.6 2.6 0 1 0 0 3.8M13.9 8.1a2.6 2.6 0 1 0 0 3.8"
          stroke="#0B3A5E"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </g>

      {/* 2. สัญลักษณ์ BY (อ้างอิงแหล่งที่มา - รูปคน) */}
      <g transform="translate(49, 5.2)">
        <circle cx="10" cy="10" r="8.6" stroke="#0B3A5E" strokeWidth="1.8" />
        <circle cx="10" cy="6.6" r="1.7" fill="#0B3A5E" />
        <path
          d="M7.3 10.6c0-.9.7-1.6 1.6-1.6h2.2c.9 0 1.6.7 1.6 1.6v2.7h-1.2v2.9H8.5v-2.9H7.3v-2.7Z"
          fill="#0B3A5E"
        />
      </g>

      {/* 3. สัญลักษณ์ NC (ไม่ใช้เพื่อการค้า - เครื่องหมายสกุลเงินคาดเส้นห้าม) */}
      <g transform="translate(86, 5.2)">
        <circle cx="10" cy="10" r="8.6" stroke="#0B3A5E" strokeWidth="1.8" />
        <path
          d="M11.7 7.6c-.4-.6-1-.9-1.8-.9-1.1 0-1.9.6-1.9 1.5s.7 1.3 1.9 1.6c1.2.3 2 .7 2 1.8s-.9 1.7-2.1 1.7c-.9 0-1.6-.4-2.1-1M9.9 5.5v9"
          stroke="#0B3A5E"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path d="M4.2 5.4 15.8 14.6" stroke="#0B3A5E" strokeWidth="1.9" strokeLinecap="round" />
      </g>

      {/* แถบล่างแสดงตัวย่อ BY - NC */}
      <text
        x="59"
        y="37.4"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="9.5"
        fontWeight="700"
        fontFamily="IBM Plex Sans Thai, system-ui, sans-serif"
        letterSpacing="1.2"
      >
        BY · NC
      </text>
    </svg>
  )
}

export default function CreativeCommonsNotice({ mediaTitle }: CreativeCommonsNoticeProps) {
  const { mediaLicense } = SITE_CONTENT

  return (
    <section
      aria-labelledby="media-cc-heading"
      className="rounded-[16px] border border-border bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="media-cc-heading"
            className="font-heading text-[18px] leading-[1.35] font-bold text-navy"
          >
            {mediaLicense.heading}
          </h2>
          <p className="mt-0.5 text-[14px] font-semibold text-primary">
            Creative Commons ({mediaLicense.code})
          </p>
        </div>
        <CcByNcBadgeSvg />
      </div>

      <hr className="my-3.5 border-border" />

      <p className="text-[15px] font-semibold text-navy">{mediaLicense.summary}</p>
      <p className="mt-1.5 text-[14px] leading-[1.6] text-ink-muted">
        {mediaLicense.description}
      </p>

      {mediaTitle && (
        <div className="mt-3 rounded-[12px] border border-border bg-sky-soft px-3.5 py-2.5 text-[13.5px] leading-[1.55] text-navy">
          <span className="font-semibold">การอ้างอิงที่มา:</span>{' '}
          <span className="break-words">
            &ldquo;{mediaTitle}&rdquo; — {mediaLicense.attributionSource}
          </span>
        </div>
      )}

      <a
        href={mediaLicense.deedUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2.5 inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-medium text-primary underline transition-colors hover:text-primary-hover"
      >
        <span>{mediaLicense.deedLinkLabel}</span>
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M14 5h5v5M10 14L19 5M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" />
        </svg>
      </a>
    </section>
  )
}
