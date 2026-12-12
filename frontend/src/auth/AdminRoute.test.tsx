import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { freezeClockAt, restoreRealClock } from '../test/clock'
import { buildToken } from '../test/token'
import { AdminRoute } from './AdminRoute'
import { SESSION_TOKEN_KEY } from './session'
import { SessionProvider } from './SessionProvider'

const NOW = '2026-06-15T12:00:00Z'
const NOW_SECONDS = new Date(NOW).getTime() / 1000
const ONE_HOUR_SECONDS = 3600

const ADMIN_MARKER = 'Admin page'
const DASHBOARD_MARKER = 'Dashboard page'
const LOGIN_MARKER = 'Login page'

function signInAs(role: 'admin' | 'user') {
  const token = buildToken({ sub: '6f1c2d3e-0000-4000-8000-000000000001', role, exp: NOW_SECONDS + ONE_HOUR_SECONDS })
  sessionStorage.setItem(SESSION_TOKEN_KEY, token)
}

function renderAtAdminPage() {
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/" element={<p>{DASHBOARD_MARKER}</p>} />
          <Route path="/login" element={<p>{LOGIN_MARKER}</p>} />
          <Route element={<AdminRoute />}>
            <Route path="/admin" element={<p>{ADMIN_MARKER}</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </SessionProvider>,
  )
}

beforeEach(() => {
  sessionStorage.clear()
  freezeClockAt(NOW)
})

afterEach(restoreRealClock)

describe('AdminRoute', () => {
  it('UI-69 a signed-in admin sees the admin page', () => {
    signInAs('admin')

    renderAtAdminPage()

    expect(screen.queryByText(ADMIN_MARKER)).not.toBeNull()
  })

  it('UI-69 a signed-in user is sent to the dashboard and the admin page is not rendered', () => {
    signInAs('user')

    renderAtAdminPage()

    expect(screen.queryByText(DASHBOARD_MARKER)).not.toBeNull()
    expect(screen.queryByText(ADMIN_MARKER)).toBeNull()
  })

  it('UI-149 a signed-out user is sent to login and the admin page is not rendered', () => {
    renderAtAdminPage()

    expect(screen.queryByText(LOGIN_MARKER)).not.toBeNull()
    expect(screen.queryByText(ADMIN_MARKER)).toBeNull()
  })
})
