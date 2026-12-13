import { Navigate, Route, Routes } from 'react-router'
import { AdminRoute } from './auth/AdminRoute'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { SessionProvider } from './auth/SessionProvider'
import { useSession } from './auth/useSession'
import { Header } from './components/Header'
import { AdminEventsPage } from './pages/AdminEventsPage'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'
import { MyBookingsPage } from './pages/MyBookingsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { RegisterPage } from './pages/RegisterPage'

// On the route, not in LoginPage: a signed-in user has nothing to do on /login (UI-264).
function LoginRoute() {
  const { isAuthenticated } = useSession()
  return isAuthenticated ? <Navigate to="/" replace /> : <LoginPage />
}

export function App() {
  return (
    <SessionProvider>
      <div className="min-h-dvh bg-cream text-ink">
        <Routes>
          <Route path="/login" element={<LoginRoute />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route element={<ProtectedRoute />}>
            <Route
              path="/"
              element={
                <>
                  <Header />
                  <DashboardPage />
                </>
              }
            />
            <Route
              path="/bookings"
              element={
                <>
                  <Header />
                  <MyBookingsPage />
                </>
              }
            />
          </Route>
          <Route element={<AdminRoute />}>
            <Route
              path="/admin"
              element={
                <>
                  <Header />
                  <AdminEventsPage />
                </>
              }
            />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>
    </SessionProvider>
  )
}
