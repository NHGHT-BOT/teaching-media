import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { SITE_CONTENT } from '../content/siteContent'
import { useAuth } from '../contexts/AuthContext'
import { brandUrl, recordPublicVisit } from '../lib/api'

type NavItem = {
  label: string
  to: string
  hash?: string
}

const NAV_ITEMS: NavItem[] = [
  { label: 'หน้าแรก', to: '/' },
  { label: 'ค้นหาสื่อ', to: '/search' },
  { label: 'กลุ่มสาระ', to: '/#subjects', hash: '#subjects' },
  { label: 'เกี่ยวกับเรา', to: '/#about', hash: '#about' },
]

export default function PublicLayout() {
  const { status: authStatus } = useAuth()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    recordPublicVisit()
  }, [])

  useEffect(() => {
    setMenuOpen(false)
    if (location.hash) {
      const id = location.hash.slice(1)
      const el = document.getElementById(id)
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }
  }, [location.pathname, location.hash])

  useEffect(() => {
    if (!menuOpen) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  function isActiveItem(item: NavItem): boolean {
    if (item.hash) {
      return location.pathname === '/' && location.hash === item.hash
    }
    if (item.to === '/') {
      return location.pathname === '/' && location.hash === ''
    }
    return location.pathname === item.to
  }

  function handleNavClick(item: NavItem) {
    setMenuOpen(false)
    if (item.hash && location.pathname === '/') {
      const el = document.getElementById(item.hash.slice(1))
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
    }
  }

  const adminTarget = authStatus === 'authenticated' ? '/admin' : '/admin/login'

  return (
    <div className="flex min-h-screen flex-col bg-white text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[10px] focus:bg-primary focus:px-4 focus:py-2.5 focus:font-medium focus:text-white"
      >
        ข้ามไปยังเนื้อหาหลัก
      </a>

      <header className="border-b border-border bg-white">
        <div className="mx-auto max-w-[1200px] px-4 min-[900px]:px-8">
          <div className="flex items-center justify-between gap-4 py-6">
            <Link
              to="/"
              onClick={() => setMenuOpen(false)}
              className="flex min-w-0 items-center gap-6 rounded-[10px]"
            >
              <img
                src={brandUrl('logo-icon.png')}
                alt=""
                className="h-12 w-auto shrink-0 object-contain"
              />
              <span className="min-w-0">
                <span className="block font-heading text-[20px] leading-tight font-bold text-navy sm:text-[22px]">
                  {SITE_CONTENT.siteName}
                </span>
                <span className="mt-0.5 block truncate text-[14px] text-ink-muted min-[900px]:text-[15px]">
                  {SITE_CONTENT.shortAffiliation}
                </span>
              </span>
            </Link>

            <nav
              aria-label="เมนูหลัก"
              className="hidden min-[900px]:flex min-[900px]:items-center min-[900px]:gap-1"
            >
              {NAV_ITEMS.map((item) => {
                const active = isActiveItem(item)
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => handleNavClick(item)}
                    aria-current={active ? 'page' : undefined}
                    className={`inline-flex min-h-[44px] items-center rounded-[10px] px-3 font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'font-semibold text-primary underline decoration-2 underline-offset-8'
                        : 'text-ink hover:bg-sky-soft hover:text-navy'
                    }`}
                  >
                    {item.label}
                  </Link>
                )
              })}
              <Link
                to={adminTarget}
                className="ml-2 inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-primary px-4 font-medium whitespace-nowrap text-primary transition-colors hover:bg-sky-soft"
              >
                เข้าสู่ระบบผู้ดูแล
              </Link>
            </nav>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-controls="mobile-main-nav"
              aria-label={menuOpen ? 'ปิดเมนูหลัก' : 'เปิดเมนูหลัก'}
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-[10px] border border-border bg-white px-3 font-medium text-navy transition-colors hover:border-primary min-[900px]:hidden"
            >
              {menuOpen ? (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              ) : (
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              )}
              <span>{menuOpen ? 'ปิด' : 'เมนู'}</span>
            </button>
          </div>

          {menuOpen && (
            <nav
              id="mobile-main-nav"
              aria-label="เมนูหลัก (มือถือ)"
              className="border-t border-border py-4 min-[900px]:hidden"
            >
              <ul className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const active = isActiveItem(item)
                  return (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        onClick={() => handleNavClick(item)}
                        aria-current={active ? 'page' : undefined}
                        className={`flex min-h-[44px] items-center rounded-[10px] px-3 font-medium ${
                          active
                            ? 'bg-sky-soft font-semibold text-primary underline decoration-2 underline-offset-4'
                            : 'text-ink hover:bg-sky-soft hover:text-navy'
                        }`}
                      >
                        {item.label}
                      </Link>
                    </li>
                  )
                })}
              </ul>
              <div className="mt-4 border-t border-border pt-4">
                <Link
                  to={adminTarget}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-full border border-primary px-5 font-medium text-primary transition-colors hover:bg-sky-soft"
                >
                  เข้าสู่ระบบผู้ดูแล
                </Link>
              </div>
            </nav>
          )}
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        <Outlet />
      </main>

      <footer className="border-t border-border bg-white">
        <div className="mx-auto max-w-[1200px] px-4 py-12 min-[900px]:px-8">
          <div className="grid gap-8 min-[900px]:grid-cols-2">
            <div>
              <p className="font-heading text-[20px] font-bold text-navy">
                {SITE_CONTENT.siteName}
              </p>
              <p className="mt-1 font-medium text-ink">{SITE_CONTENT.fullAffiliation}</p>
              <p className="mt-2 text-ink-muted">
                ผลผลิตจาก{SITE_CONTENT.courseOrigin}
              </p>
            </div>
            <div>
              <p className="font-heading text-[18px] font-semibold text-navy">
                {SITE_CONTENT.contact.heading}
              </p>
              <p className="mt-2 text-ink-muted">{SITE_CONTENT.contact.address}</p>
              <p className="mt-1 text-ink-muted">{SITE_CONTENT.contact.phone}</p>
              <p className="mt-1 text-ink-muted">{SITE_CONTENT.contact.channel}</p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6 text-ink-muted">
            <p>© {SITE_CONTENT.fullAffiliation}</p>
            <Link
              to="/privacy"
              className="inline-flex min-h-[44px] items-center font-medium text-primary underline hover:text-primary-hover"
            >
              ประกาศความเป็นส่วนตัว
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
