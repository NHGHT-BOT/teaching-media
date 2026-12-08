import { Link } from 'react-router-dom'
import { SITE_CONTENT } from '../content/siteContent'

export default function PrivacyPage() {
  const { privacyNotice } = SITE_CONTENT

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 min-[900px]:px-8 min-[900px]:py-12">
      <nav aria-label="เส้นทางนำทาง" className="text-ink-muted">
        <ol className="flex flex-wrap items-center gap-2">
          <li>
            <Link to="/" className="text-primary underline hover:text-primary-hover">
              หน้าแรก
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="font-medium text-ink">
            {privacyNotice.title}
          </li>
        </ol>
      </nav>

      <h1 className="mt-3 font-heading text-[28px] leading-[1.3] font-bold text-navy min-[900px]:text-[36px]">
        {privacyNotice.title}
      </h1>

      <div className="mt-5 rounded-[16px] border border-border bg-sky-soft p-5 text-navy">
        <p className="font-medium">{privacyNotice.statusBanner}</p>
      </div>

      <article className="mt-8 max-w-[780px] space-y-6 rounded-[16px] border border-border bg-white p-6 sm:p-8">
        {privacyNotice.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="font-heading text-[22px] font-bold text-navy">{section.heading}</h2>
            <p className="mt-2 text-ink">{section.body}</p>
          </section>
        ))}

        <div className="border-t border-border pt-6">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center rounded-[10px] border border-primary px-5 font-medium text-primary transition-colors hover:bg-sky-soft"
          >
            กลับหน้าแรก
          </Link>
        </div>
      </article>
    </div>
  )
}
