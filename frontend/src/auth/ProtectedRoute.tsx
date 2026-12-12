import { Navigate, Outlet } from 'react-router'
import { useSession } from './useSession'

export function ProtectedRoute() {
  const { isAuthenticated } = useSession()
  return isAuthenticated ? <Outlet /> : <Navigate to="/login" replace />
}
