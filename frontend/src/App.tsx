import { Route, Routes } from 'react-router'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { SessionProvider } from './auth/SessionProvider'
import { Header } from './components/Header'
import { DashboardPage } from './pages/DashboardPage'
import { LoginPage } from './pages/LoginPage'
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
          </Route>
        </Routes>
      </div>
    </SessionProvider>
  )
}
