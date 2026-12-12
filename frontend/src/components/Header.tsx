import { NavLink, useNavigate } from 'react-router'
import { useSession } from '../auth/useSession'
import { SkipLink } from './skipToContent'

const NAV_LINK = 'py-1 font-medium aria-[current=page]:text-vermilion aria-[current=page]:underline'

export function Header() {
  const { isAuthenticated, role, signOut } = useSession()
  const navigate = useNavigate()

  if (!isAuthenticated) {
    return null
  }

  function logOut() {
    signOut()
    void navigate('/login', { replace: true })
  }

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-grey bg-paper px-4 py-3">
      <SkipLink />
      <nav aria-label="Main" className="flex flex-wrap gap-4">
        <NavLink to="/" className={NAV_LINK}>Events</NavLink>
        <NavLink to="/bookings" className={NAV_LINK}>My bookings</NavLink>
        {role === 'admin' && <NavLink to="/admin" className={NAV_LINK}>Admin</NavLink>}
      </nav>
      <button type="button" onClick={logOut} className="rounded border border-grey px-3 py-1 font-medium">
        Log out
      </button>
    </header>
  )
}
