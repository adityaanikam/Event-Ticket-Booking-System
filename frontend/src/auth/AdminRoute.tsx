import { Navigate, Outlet } from 'react-router'
import { useSession } from './useSession'

export function AdminRoute() {
  const { isAuthenticated, role } = useSession()
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }
  return role === 'admin' ? <Outlet /> : <Navigate to="/" replace />
}
