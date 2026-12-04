import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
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

const routerBasename = import.meta.env.BASE_URL.replace(/\/+$/, '') || undefined

function NotFound() {
  return (
    <main className="mx-auto max-w-[1200px] px-4 py-12 sm:px-8">
      <h1 className="font-heading text-[28px] font-bold text-navy">ไม่พบหน้าที่ต้องการ</h1>
      <Link to="/" className="mt-4 inline-block text-primary underline">
        กลับหน้าแรก
      </Link>
    </main>
  )
}

export default function App() {
  return (
    <BrowserRouter basename={routerBasename}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<HomePage />} />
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
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
