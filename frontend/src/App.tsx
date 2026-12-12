import { Route, Routes } from 'react-router'
import { AdminRoute } from './auth/AdminRoute'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { SessionProvider } from './auth/SessionProvider'
import { Header } from './components/Header'
import { AdminEventsPage } from './pages/AdminEventsPage'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'
import { MyBookingsPage } from './pages/MyBookingsPage'
import { RegisterPage } from './pages/RegisterPage'

export function App() {
  return (
    <SessionProvider>
      <div className="min-h-dvh bg-cream text-ink">
        <Routes>
          <Route path="/login" element={<LoginPage />} />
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
        </Routes>
      </div>
    </SessionProvider>
  )
}
