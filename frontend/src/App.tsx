import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import PublicLayout from './components/PublicLayout'
import RequireAdmin from './components/RequireAdmin'
import { AuthProvider } from './contexts/AuthContext'
import AdminGradesPage from './pages/AdminGradesPage'
import AdminHomePage from './pages/AdminHomePage'
import AdminLayout from './pages/AdminLayout'
import AdminLoginPage from './pages/AdminLoginPage'
import AdminMediaFormPage from './pages/AdminMediaFormPage'
import AdminMediaPage from './pages/AdminMediaPage'
import AdminSubjectsPage from './pages/AdminSubjectsPage'
import AdminUsersPage from './pages/AdminUsersPage'
import HomePage from './pages/HomePage'
import MediaDetailPage from './pages/MediaDetailPage'
import PrivacyPage from './pages/PrivacyPage'
import SearchPage from './pages/SearchPage'

const routerBasename = import.meta.env.BASE_URL.replace(/\/+$/, '') || undefined

function NotFound() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-12 min-[900px]:px-8">
      <div className="rounded-[16px] border border-border bg-white p-8">
        <h1 className="font-heading text-[28px] font-bold text-navy min-[900px]:text-[36px]">
          ไม่พบหน้าที่ต้องการ
        </h1>
        <p className="mt-2 text-ink-muted">
          หน้าที่คุณกำลังเข้าถึงอาจถูกย้ายหรือยังไม่เปิดใช้งาน
        </p>
        <Link
          to="/"
          className="mt-5 inline-flex min-h-[44px] items-center rounded-[10px] bg-primary px-5 font-medium text-white hover:bg-primary-hover"
        >
          กลับหน้าแรก
        </Link>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter basename={routerBasename}>
      <AuthProvider>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/media/:slug" element={<MediaDetailPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<RequireAdmin />}>
            <Route element={<AdminLayout />}>
              <Route index element={<AdminHomePage />} />
              <Route path="media" element={<AdminMediaPage />} />
              <Route path="media/new" element={<AdminMediaFormPage />} />
              <Route path="media/:id/edit" element={<AdminMediaFormPage />} />
              <Route path="subjects" element={<AdminSubjectsPage />} />
              <Route path="grades" element={<AdminGradesPage />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
