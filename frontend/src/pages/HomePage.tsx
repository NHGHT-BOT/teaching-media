import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { apiUrl } from '../lib/api'

type Health = { status: string; service: string; time: string }
type State =
  | { kind: 'loading' }
  | { kind: 'ok'; data: Health }
  | { kind: 'error' }

export default function HomePage() {
  const { status: authStatus } = useAuth()
  const [state, setState] = useState<State>({ kind: 'loading' })
  const controllerRef = useRef<AbortController | null>(null)

  const check = useCallback(async () => {
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setState({ kind: 'loading' })
    try {
      const res = await fetch(apiUrl('health'), { signal: controller.signal })
      if (!res.ok) throw new Error(String(res.status))
      const data = (await res.json()) as Health
      setState({ kind: 'ok', data })
    } catch {
      if (!controller.signal.aborted) setState({ kind: 'error' })
    }
  }, [])

  useEffect(() => {
    void check()
    return () => controllerRef.current?.abort()
  }, [check])

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-12 sm:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-[28px] font-bold text-navy sm:text-[36px]">
            คลังสื่อการสอน
          </h1>
          <p className="text-ink-muted">คณะครุศาสตร์ มหาวิทยาลัยราชภัฏเทพสตรี</p>
        </div>
        <Link
          to={authStatus === 'authenticated' ? '/admin' : '/admin/login'}
          className="inline-flex min-h-[44px] items-center rounded-full border border-primary px-5 font-medium text-primary hover:bg-sky-soft"
        >
          {authStatus === 'authenticated' ? 'ไปหน้าผู้ดูแล' : 'เข้าสู่ระบบผู้ดูแล'}
        </Link>
      </div>

      <section
        className="mt-8 rounded-2xl border border-border bg-sky-soft p-6"
        aria-live="polite"
      >
        <h2 className="font-heading text-[24px] font-semibold text-navy">
          สถานะการเชื่อมต่อ API
        </h2>
        {state.kind === 'loading' && <p className="mt-2 text-ink">กำลังเชื่อมต่อ...</p>}
        {state.kind === 'ok' && (
          <dl className="mt-2 text-ink">
            <p className="font-semibold">เชื่อมต่อ API สำเร็จ</p>
            <div>status: {state.data.status}</div>
            <div>service: {state.data.service}</div>
            <div>time: {state.data.time}</div>
          </dl>
        )}
        {state.kind === 'error' && (
          <p className="mt-2 text-danger">
            เชื่อมต่อ API ไม่สำเร็จ กรุณาตรวจสอบว่าได้รัน PHP API ไว้แล้ว
            (php -S 127.0.0.1:8000 api/index.php)
          </p>
        )}
        <button
          type="button"
          onClick={() => void check()}
          className="mt-4 min-h-[44px] rounded-[10px] bg-primary px-5 font-medium text-white hover:bg-primary-hover"
        >
          ตรวจสอบอีกครั้ง
        </button>
      </section>
    </main>
  )
}
