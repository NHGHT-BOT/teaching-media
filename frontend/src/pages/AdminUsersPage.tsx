import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { ApiError, apiRequest, type AdminManagedUser, type AdminRole } from '../lib/api'

type FormMode =
  | { kind: 'closed' }
  | { kind: 'create' }
  | { kind: 'edit'; target: AdminManagedUser }
  | { kind: 'password'; target: AdminManagedUser }

const ROLE_LABEL: Record<AdminRole, string> = {
  super_admin: 'ผู้ดูแลสูงสุด',
  admin: 'ผู้ดูแล',
}

const USERNAME_PATTERN = /^[a-zA-Z0-9._-]{3,100}$/

function formatLastLogin(raw: string | null): string {
  if (!raw) return 'ยังไม่เคยเข้าสู่ระบบ'
  const date = new Date(raw.replace(' ', 'T') + '+07:00')
  if (Number.isNaN(date.getTime())) return raw
  return date.toLocaleString('th-TH', {
    timeZone: 'Asia/Bangkok',
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

const inputCls =
  'mt-1 block min-h-[44px] w-full rounded-[10px] border border-input-border bg-white px-3 text-ink'

export default function AdminUsersPage() {
  const { user, csrfToken, refresh } = useAuth()
  const isSuper = user?.role === 'super_admin'

  const [items, setItems] = useState<AdminManagedUser[]>([])
  const [loading, setLoading] = useState(isSuper)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [mode, setMode] = useState<FormMode>({ kind: 'closed' })
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState<AdminRole>('admin')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [togglingId, setTogglingId] = useState<number | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const handleAuthError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        void refresh()
        return true
      }
      return false
    },
    [refresh],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await apiRequest<{ items: AdminManagedUser[] }>('admin/users')
      setItems(res.items)
    } catch (err) {
      if (handleAuthError(err)) return
      setLoadError(
        err instanceof ApiError ? err.message : 'โหลดรายการผู้ดูแลไม่สำเร็จ กรุณาลองใหม่',
      )
    } finally {
      setLoading(false)
    }
  }, [handleAuthError])

  useEffect(() => {
    if (isSuper) void load()
  }, [isSuper, load])

  if (!isSuper) {
    return (
      <section>
        <div role="alert" className="rounded-2xl border border-border bg-white p-6">
          <h1 className="font-heading text-[28px] font-bold text-navy">ไม่มีสิทธิ์เข้าถึงส่วนนี้</h1>
          <p className="mt-2 text-ink">
            เฉพาะผู้ดูแลสูงสุด (super_admin) เท่านั้นที่จัดการผู้ดูแลระบบได้
          </p>
          <Link
            to="/admin"
            className="mt-4 inline-flex min-h-[44px] items-center rounded-[10px] bg-primary px-5 font-medium text-white hover:bg-primary-hover"
          >
            กลับหน้าหลักผู้ดูแล
          </Link>
        </div>
      </section>
    )
  }

  const activeSuperCount = items.filter((u) => u.role === 'super_admin' && u.is_active).length
  const isLastSuper = (u: AdminManagedUser) =>
    u.role === 'super_admin' && u.is_active && activeSuperCount <= 1

  function resetFields() {
    setUsername('')
    setFullName('')
    setRole('admin')
    setPassword('')
    setConfirmPassword('')
    setFormError(null)
    setNotice(null)
    setActionError(null)
  }

  function openCreate() {
    resetFields()
    setMode({ kind: 'create' })
  }

  function openEdit(target: AdminManagedUser) {
    resetFields()
    setFullName(target.full_name)
    setRole(target.role)
    setMode({ kind: 'edit', target })
  }

  function openPassword(target: AdminManagedUser) {
    resetFields()
    setMode({ kind: 'password', target })
  }

  function closeForm() {
    setMode({ kind: 'closed' })
    setPassword('')
    setConfirmPassword('')
    setFormError(null)
  }

  function validatePasswordPair(): string | null {
    if (password.trim() === '' || password.length < 10) return 'รหัสผ่านต้องยาวอย่างน้อย 10 ตัวอักษร'
    if (password.length > 200) return 'รหัสผ่านต้องยาวไม่เกิน 200 ตัวอักษร'
    if (password !== confirmPassword) return 'รหัสผ่านทั้งสองครั้งไม่ตรงกัน'
    return null
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (mode.kind === 'closed') return
    setFormError(null)
    setNotice(null)

    const trimmedName = fullName.trim()
    let request: { path: string; method: string; body: Record<string, unknown> }
    let successMessage: string
    let touchesSelf = false

    if (mode.kind === 'create') {
      const trimmedUser = username.trim()
      if (!USERNAME_PATTERN.test(trimmedUser)) {
        setFormError('ชื่อผู้ใช้ต้องยาว 3–100 ตัวอักษร และใช้ได้เฉพาะ a-z, A-Z, 0-9, . _ -')
        return
      }
      if (trimmedName === '' || trimmedName.length > 150) {
        setFormError('กรุณากรอกชื่อ-นามสกุล (1–150 ตัวอักษร)')
        return
      }
      const pwErr = validatePasswordPair()
      if (pwErr) {
        setFormError(pwErr)
        return
      }
      request = {
        path: 'admin/users',
        method: 'POST',
        body: { username: trimmedUser, full_name: trimmedName, role, password },
      }
      successMessage = `เพิ่มผู้ดูแล "${trimmedUser}" เรียบร้อยแล้ว`
    } else if (mode.kind === 'edit') {
      if (trimmedName === '' || trimmedName.length > 150) {
        setFormError('กรุณากรอกชื่อ-นามสกุล (1–150 ตัวอักษร)')
        return
      }
      request = {
        path: `admin/users/${mode.target.id}`,
        method: 'PATCH',
        body: { full_name: trimmedName, role },
      }
      successMessage = `บันทึกการแก้ไขผู้ดูแล "${mode.target.username}" เรียบร้อยแล้ว`
      touchesSelf = mode.target.id === user?.id
    } else {
      const pwErr = validatePasswordPair()
      if (pwErr) {
        setFormError(pwErr)
        return
      }
      request = {
        path: `admin/users/${mode.target.id}`,
        method: 'PATCH',
        body: { password },
      }
      successMessage = `ตั้งรหัสผ่านใหม่ให้ "${mode.target.username}" เรียบร้อยแล้ว`
    }

    setSaving(true)
    try {
      await apiRequest(request.path, { method: request.method, body: request.body, csrfToken })
      setNotice(successMessage)
      closeForm()
      await load()
      if (touchesSelf) await refresh()
    } catch (err) {
      if (handleAuthError(err)) return
      setFormError(err instanceof ApiError ? err.message : 'บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่')
    } finally {
      setSaving(false)
    }
  }

  async function onToggleActive(item: AdminManagedUser) {
    setActionError(null)
    setNotice(null)
    const nextActive = !item.is_active
    if (
      !nextActive &&
      item.id === user?.id &&
      !window.confirm('คุณกำลังจะปิดใช้งานบัญชีของตนเอง หากดำเนินการต่อจะออกจากระบบทันที ยืนยันหรือไม่?')
    ) {
      return
    }
    setTogglingId(item.id)
    try {
      await apiRequest(`admin/users/${item.id}`, {
        method: 'PATCH',
        body: { is_active: nextActive },
        csrfToken,
      })
      setNotice(
        nextActive
          ? `เปิดใช้งานผู้ดูแล "${item.username}" แล้ว`
          : `ปิดใช้งานผู้ดูแล "${item.username}" แล้ว`,
      )
      await load()
      if (item.id === user?.id) await refresh()
    } catch (err) {
      if (handleAuthError(err)) return
      setActionError(
        err instanceof ApiError ? err.message : 'เปลี่ยนสถานะผู้ดูแลไม่สำเร็จ กรุณาลองใหม่',
      )
    } finally {
      setTogglingId(null)
    }
  }

  const editingLastSuper = mode.kind === 'edit' && isLastSuper(mode.target)

  return (
    <section>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-[28px] font-bold text-navy sm:text-[36px]">
            จัดการผู้ดูแลระบบ
          </h1>
          <p className="mt-1 text-ink-muted">
            เพิ่มผู้ดูแล ปิดใช้งาน และตั้งรหัสผ่านใหม่ ต้องเหลือผู้ดูแลสูงสุดที่เปิดใช้งานอย่างน้อย 1 คนเสมอ
          </p>
        </div>
        {mode.kind === 'closed' && (
          <button
            type="button"
            onClick={openCreate}
            className="min-h-[44px] rounded-[10px] bg-primary px-5 font-medium text-white hover:bg-primary-hover"
          >
            + เพิ่มผู้ดูแล
          </button>
        )}
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="mt-4 rounded-[14px] border border-border bg-sky-soft px-4 py-3 text-navy"
        >
          {notice}
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="mt-4 rounded-[14px] border border-danger bg-white px-4 py-3 font-medium text-danger"
        >
          {actionError}
        </div>
      )}

      {mode.kind !== 'closed' && (
        <form
          onSubmit={onSubmit}
          noValidate
          className="mt-6 rounded-2xl border border-border bg-white p-6"
        >
          <h2 className="font-heading text-[22px] font-semibold text-navy">
            {mode.kind === 'create'
              ? 'เพิ่มผู้ดูแล'
              : mode.kind === 'edit'
                ? 'แก้ไขข้อมูลผู้ดูแล'
                : 'ตั้งรหัสผ่านใหม่'}
          </h2>

          {mode.kind !== 'create' && (
            <p className="mt-2 text-ink">
              ผู้ดูแล: <strong>{mode.target.full_name}</strong> ({mode.target.username})
            </p>
          )}

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {mode.kind === 'create' && (
              <div className="sm:col-span-2">
                <label htmlFor="user-username" className="font-medium text-ink">
                  ชื่อผู้ใช้ <span className="text-danger">*</span>
                </label>
                <input
                  id="user-username"
                  type="text"
                  required
                  maxLength={100}
                  autoComplete="off"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className={inputCls}
                />
                <p className="mt-1 text-[15px] text-ink-muted">
                  3–100 ตัวอักษร ใช้ได้เฉพาะ a-z, A-Z, 0-9, . _ -
                </p>
              </div>
            )}

            {(mode.kind === 'create' || mode.kind === 'edit') && (
              <>
                <div className="sm:col-span-2">
                  <label htmlFor="user-fullname" className="font-medium text-ink">
                    ชื่อ-นามสกุล <span className="text-danger">*</span>
                  </label>
                  <input
                    id="user-fullname"
                    type="text"
                    required
                    maxLength={150}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="user-role" className="font-medium text-ink">
                    สิทธิ์
                  </label>
                  <select
                    id="user-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as AdminRole)}
                    className={inputCls}
                  >
                    <option value="admin">{ROLE_LABEL.admin}</option>
                    <option value="super_admin">{ROLE_LABEL.super_admin}</option>
                  </select>
                  {editingLastSuper && (
                    <p className="mt-1 text-[15px] text-ink-muted">
                      นี่คือผู้ดูแลสูงสุดคนสุดท้ายที่เปิดใช้งาน หากลดสิทธิ์จะถูกปฏิเสธ
                    </p>
                  )}
                </div>
              </>
            )}

            {(mode.kind === 'create' || mode.kind === 'password') && (
              <>
                <div>
                  <label htmlFor="user-password" className="font-medium text-ink">
                    {mode.kind === 'create' ? 'รหัสผ่าน' : 'รหัสผ่านใหม่'}{' '}
                    <span className="text-danger">*</span>
                  </label>
                  <input
                    id="user-password"
                    type="password"
                    required
                    minLength={10}
                    maxLength={200}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={inputCls}
                  />
                  <p className="mt-1 text-[15px] text-ink-muted">อย่างน้อย 10 ตัวอักษร</p>
                </div>
                <div>
                  <label htmlFor="user-confirm" className="font-medium text-ink">
                    ยืนยันรหัสผ่าน <span className="text-danger">*</span>
                  </label>
                  <input
                    id="user-confirm"
                    type="password"
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </>
            )}
          </div>

          {formError && (
            <p role="alert" className="mt-4 font-medium text-danger">
              {formError}
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-[10px] bg-primary px-5 font-medium text-white hover:bg-primary-hover disabled:opacity-60"
            >
              {saving ? 'กำลังบันทึก...' : 'บันทึก'}
            </button>
            <button
              type="button"
              onClick={closeForm}
              disabled={saving}
              className="min-h-[44px] rounded-[10px] border border-input-border bg-white px-5 font-medium text-ink hover:bg-sky-soft disabled:opacity-60"
            >
              ยกเลิก
            </button>
          </div>
        </form>
      )}

      <div className="mt-6 rounded-2xl border border-border bg-white">
        {loading && (
          <p className="p-6 text-ink" aria-live="polite">
            กำลังโหลดรายการผู้ดูแล...
          </p>
        )}

        {!loading && loadError && (
          <div className="p-6" role="alert">
            <p className="font-medium text-danger">{loadError}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-3 min-h-[44px] rounded-[10px] bg-primary px-4 font-medium text-white hover:bg-primary-hover"
            >
              ลองใหม่อีกครั้ง
            </button>
          </div>
        )}

        {!loading && !loadError && items.length === 0 && (
          <p className="p-6 text-ink-muted">ยังไม่มีข้อมูลผู้ดูแล</p>
        )}

        {!loading && !loadError && items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border bg-sky-soft text-navy">
                  <th className="px-4 py-3 font-semibold">ชื่อผู้ใช้</th>
                  <th className="px-4 py-3 font-semibold">ชื่อ-นามสกุล</th>
                  <th className="px-4 py-3 font-semibold">สิทธิ์</th>
                  <th className="px-4 py-3 font-semibold">สถานะ</th>
                  <th className="px-4 py-3 font-semibold">เข้าสู่ระบบล่าสุด</th>
                  <th className="px-4 py-3 font-semibold">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const lastSuper = isLastSuper(item)
                  return (
                    <tr key={item.id} className="border-b border-border last:border-b-0">
                      <td className="px-4 py-3 align-top text-ink">
                        <div className="font-medium">{item.username}</div>
                        {item.id === user?.id && (
                          <span className="mt-1 inline-block rounded-full border border-border bg-sky-soft px-3 py-1 text-[14px] font-medium text-navy">
                            บัญชีของคุณ
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top text-ink">{item.full_name}</td>
                      <td className="px-4 py-3 align-top text-ink">{ROLE_LABEL[item.role]}</td>
                      <td className="px-4 py-3 align-top">
                        {item.is_active ? (
                          <span className="inline-block rounded-full border border-border bg-sky-soft px-3 py-1 text-[14px] font-medium text-navy">
                            เปิดใช้งาน
                          </span>
                        ) : (
                          <span className="inline-block rounded-full border border-input-border bg-white px-3 py-1 text-[14px] font-medium text-ink-muted">
                            ปิดใช้งาน
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top text-ink">
                        {formatLastLogin(item.last_login_at)}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="min-h-[44px] rounded-[10px] border border-primary bg-white px-4 font-medium text-primary hover:bg-sky-soft"
                          >
                            แก้ไข
                          </button>
                          <button
                            type="button"
                            onClick={() => openPassword(item)}
                            className="min-h-[44px] rounded-[10px] border border-primary bg-white px-4 font-medium text-primary hover:bg-sky-soft"
                          >
                            ตั้งรหัสผ่านใหม่
                          </button>
                          <button
                            type="button"
                            onClick={() => void onToggleActive(item)}
                            disabled={togglingId === item.id || lastSuper}
                            className="min-h-[44px] rounded-[10px] border border-input-border bg-white px-4 font-medium text-ink hover:bg-sky-soft disabled:opacity-60"
                          >
                            {togglingId === item.id
                              ? 'กำลังบันทึก...'
                              : item.is_active
                                ? 'ปิดใช้งาน'
                                : 'เปิดใช้งาน'}
                          </button>
                        </div>
                        {lastSuper && (
                          <p className="mt-1 text-[15px] text-ink-muted">ผู้ดูแลสูงสุดคนสุดท้าย</p>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
