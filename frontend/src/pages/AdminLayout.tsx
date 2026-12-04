import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

export default function AdminLayout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)

  async function onLogout() {
    setBusy(true)
    try {
      await logout()
    } catch {
      // logout() เคลียร์สถานะฝั่งหน้าเว็บเสมอ แม้เรียก API ไม่สำเร็จ
    } finally {
      setBusy(false)
      navigate('/admin/login', { replace: true })
    }
  }

  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-border bg-sky-soft p-4 md:w-64 md:border-b-0 md:border-r">
        <p className="font-heading text-[20px] font-bold text-navy">หลังบ้านคลังสื่อ</p>
        <nav aria-label="เมนูผู้ดูแล" className="mt-4 space-y-1">
          <NavLink
            to="/admin"
            end
            className={({ isActive }) =>
              `flex min-h-[44px] items-center rounded-[10px] px-3 font-medium ${
                isActive ? 'bg-primary text-white' : 'text-navy hover:bg-white'
              }`
            }
          >
            หน้าหลักผู้ดูแล
          </NavLink>
          <NavLink
            to="/admin/media"
            className={({ isActive }) =>
              `flex min-h-[44px] items-center rounded-[10px] px-3 font-medium ${
                isActive ? 'bg-primary text-white' : 'text-navy hover:bg-white'
              }`
            }
          >
            สื่อการสอน
          </NavLink>
          <NavLink
            to="/admin/subjects"
            className={({ isActive }) =>
              `flex min-h-[44px] items-center rounded-[10px] px-3 font-medium ${
                isActive ? 'bg-primary text-white' : 'text-navy hover:bg-white'
              }`
            }
          >
            กลุ่มสาระการเรียนรู้
          </NavLink>
          <NavLink
            to="/admin/grades"
            className={({ isActive }) =>
              `flex min-h-[44px] items-center rounded-[10px] px-3 font-medium ${
                isActive ? 'bg-primary text-white' : 'text-navy hover:bg-white'
              }`
            }
          >
            ระดับชั้น
          </NavLink>
          {user?.role === 'super_admin' && (
            <NavLink
              to="/admin/users"
              className={({ isActive }) =>
                `flex min-h-[44px] items-center rounded-[10px] px-3 font-medium ${
                  isActive ? 'bg-primary text-white' : 'text-navy hover:bg-white'
                }`
              }
            >
              ผู้ดูแลระบบ
            </NavLink>
          )}
        </nav>
        <div className="mt-6 border-t border-border pt-4 text-ink">
          <p className="font-medium">{user?.full_name}</p>
          <p className="text-ink-muted">
            {user?.role === 'super_admin' ? 'ผู้ดูแลสูงสุด' : 'ผู้ดูแล'}
          </p>
          <button
            type="button"
            onClick={() => void onLogout()}
            disabled={busy}
            className="mt-3 min-h-[44px] rounded-[10px] border border-primary px-4 font-medium text-primary hover:bg-white disabled:opacity-60"
          >
            ออกจากระบบ
          </button>
        </div>
      </aside>
      <main className="flex-1 p-4 sm:p-8">
        <Outlet />
      </main>
    </div>
  )
}
