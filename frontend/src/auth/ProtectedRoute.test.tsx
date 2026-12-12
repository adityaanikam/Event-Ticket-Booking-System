import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { ApiRequestError, request } from '../api/client'
import { freezeClockAt, restoreRealClock } from '../test/clock'
import { errorResponse, restoreFetch, stubFetch, type FetchMock } from '../test/fetchMock'
import { buildToken } from '../test/token'
import { ProtectedRoute } from './ProtectedRoute'
import { SESSION_TOKEN_KEY } from './session'
import { SessionProvider } from './SessionProvider'
import { useSession } from './useSession'

const NOW = '2026-06-15T12:00:00Z'
const NOW_SECONDS = new Date(NOW).getTime() / 1000
const ONE_HOUR_SECONDS = 3600
const USER_TOKEN = buildToken({
  sub: '6f1c2d3e-0000-4000-8000-000000000001',
  role: 'user',
  exp: NOW_SECONDS + ONE_HOUR_SECONDS,
})

const LOGIN_MARKER = 'Login page'
const PROTECTED_MARKER = 'Protected page'

let fetchMock: FetchMock

function SignOutButton() {
  const { signOut } = useSession()
  return <button onClick={signOut}>Sign out</button>
}

function renderAtProtectedPage() {
  render(
    <SessionProvider>
      <SignOutButton />
      <MemoryRouter initialEntries={['/protected']}>
        <Routes>
          <Route path="/login" element={<p>{LOGIN_MARKER}</p>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/protected" element={<p>{PROTECTED_MARKER}</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </SessionProvider>,
  )
}

function signIn() {
  sessionStorage.setItem(SESSION_TOKEN_KEY, USER_TOKEN)
}

beforeEach(() => {
  sessionStorage.clear()
  freezeClockAt(NOW)
  fetchMock = stubFetch()
})

afterEach(() => {
  restoreFetch()
  restoreRealClock()
})

describe('ProtectedRoute', () => {
  it('UI-146 a signed-in user sees the protected page', () => {
    signIn()

    renderAtProtectedPage()

    expect(screen.queryByText(PROTECTED_MARKER)).not.toBeNull()
    expect(screen.queryByText(LOGIN_MARKER)).toBeNull()
  })

  it('UI-08 a signed-out user is sent to login and the protected page is not rendered', () => {
    renderAtProtectedPage()

    expect(screen.queryByText(LOGIN_MARKER)).not.toBeNull()
    expect(screen.queryByText(PROTECTED_MARKER)).toBeNull()
  })

  it('UI-147 signing out on a protected page sends the user to login', () => {
    signIn()
    renderAtProtectedPage()
    expect(screen.queryByText(PROTECTED_MARKER)).not.toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(screen.queryByText(LOGIN_MARKER)).not.toBeNull()
    expect(screen.queryByText(PROTECTED_MARKER)).toBeNull()
  })

  it('UI-148 a 401 UNAUTHORIZED on a protected page sends the user to login', async () => {
    signIn()
    renderAtProtectedPage()
    expect(screen.queryByText(PROTECTED_MARKER)).not.toBeNull()
    fetchMock.mockResolvedValue(errorResponse(401, 'UNAUTHORIZED', 'A valid access token is required.'))

    await act(async () => {
      await expect(request('/api/bookings/me', { method: 'GET', token: USER_TOKEN })).rejects.toBeInstanceOf(
        ApiRequestError,
      )
    })

    expect(screen.queryByText(LOGIN_MARKER)).not.toBeNull()
    expect(screen.queryByText(PROTECTED_MARKER)).toBeNull()
  })
})
