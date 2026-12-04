import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

export default function AdminHomePage() {
  const { user } = useAuth()
  return (
    <section>
      <h1 className="font-heading text-[28px] font-bold text-navy sm:text-[36px]">
        หน้าหลักผู้ดูแล
      </h1>
      <div className="mt-6 rounded-2xl border border-border bg-white p-6">
        <p className="text-ink">
          เข้าสู่ระบบสำเร็จในชื่อ <strong>{user?.full_name}</strong> ({user?.username})
        </p>
        <p className="mt-2 text-ink-muted">
          เลือกหมวดงานที่ต้องการจัดการจากด้านล่างหรือแถบเมนูด้านซ้าย
        </p>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Link
          to="/admin/subjects"
          className="block rounded-2xl border border-border bg-white p-5 transition-colors hover:border-primary"
        >
          <h2 className="font-heading text-[20px] font-semibold text-navy">
            จัดการกลุ่มสาระการเรียนรู้
          </h2>
          <p className="mt-1 text-ink-muted">
            เพิ่ม แก้ไข จัดลำดับ และซ่อนหรือเปิดใช้งานกลุ่มสาระการเรียนรู้
          </p>
        </Link>
        <Link
          to="/admin/grades"
          className="block rounded-2xl border border-border bg-white p-5 transition-colors hover:border-primary"
        >
          <h2 className="font-heading text-[20px] font-semibold text-navy">
            จัดการระดับชั้น
          </h2>
          <p className="mt-1 text-ink-muted">
            เพิ่ม แก้ไข จัดลำดับ ระดับชั้นประถมศึกษาและมัธยมศึกษา รวมถึงซ่อนหรือเปิดใช้งาน
          </p>
        </Link>
        {user?.role === 'super_admin' && (
          <Link
            to="/admin/users"
            className="block rounded-2xl border border-border bg-white p-5 transition-colors hover:border-primary"
          >
            <h2 className="font-heading text-[20px] font-semibold text-navy">
              จัดการผู้ดูแลระบบ
            </h2>
            <p className="mt-1 text-ink-muted">
              เพิ่ม ปิดใช้งาน แก้ไขข้อมูล และตั้งรหัสผ่านใหม่สำหรับผู้ดูแล
            </p>
          </Link>
        )}
      </div>
    </section>
  )
}
