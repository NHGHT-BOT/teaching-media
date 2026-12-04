import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { ApiError } from '../lib/api'

function safeTarget(from: unknown): string {
  if (
    typeof from === 'string' &&
    (from === '/admin' || from.startsWith('/admin/')) &&
    !from.startsWith('/admin/login') &&
    !from.startsWith('//')
  ) {
    return from
  }
  return '/admin'
}

export default function AdminLoginPage() {
  const { status, login } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const target = safeTarget((location.state as { from?: unknown } | null)?.from)

  if (status === 'authenticated') return <Navigate to={target} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await login(username, password)
      navigate(target, { replace: true })
    } catch (err) {
      if (err instanceof ApiError) setError(err.message)
      else setError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง')
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  const inputCls =
    'mt-1 block min-h-[44px] w-full rounded-[10px] border border-input-border bg-white px-3 text-ink'

  return (
    <main className="mx-auto flex min-h-screen max-w-[480px] flex-col justify-center px-4 py-12">
      <div className="rounded-2xl border border-border bg-white p-6 sm:p-8">
        <h1 className="font-heading text-[28px] font-bold text-navy">เข้าสู่ระบบผู้ดูแล</h1>
        <p className="mt-1 text-ink-muted">คลังสื่อการสอน คณะครุศาสตร์ มรภ.เทพสตรี</p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          <div>
            <label htmlFor="username" className="font-medium text-ink">
              ชื่อผู้ใช้
            </label>
            <input
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="password" className="font-medium text-ink">
              รหัสผ่าน
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputCls}
            />
          </div>
          {error && (
            <p role="alert" className="font-medium text-danger">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy || username.trim() === '' || password === ''}
            className="min-h-[44px] w-full rounded-[10px] bg-primary px-5 font-medium text-white hover:bg-primary-hover disabled:opacity-60"
          >
            {busy ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
          </button>
        </form>

        <Link to="/" className="mt-6 inline-block text-primary underline">
          กลับหน้าแรก
        </Link>
      </div>
    </main>
  )
}
