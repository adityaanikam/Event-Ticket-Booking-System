import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { ApiRequestError, request } from '../api/client'
import { freezeClockAt, restoreRealClock } from '../test/clock'
import { errorResponse, restoreFetch, stubFetch, type FetchMock } from '../test/fetchMock'
import { buildToken } from '../test/token'
import { SESSION_TOKEN_KEY } from './session'
import { SessionProvider } from './SessionProvider'
import { useSession } from './useSession'

const NOW = '2026-06-15T12:00:00Z'
const NOW_SECONDS = new Date(NOW).getTime() / 1000
const ONE_HOUR_SECONDS = 3600
const USER_ID = '6f1c2d3e-0000-4000-8000-000000000001'

function validToken(role: 'admin' | 'user'): string {
  return buildToken({ sub: USER_ID, role, exp: NOW_SECONDS + ONE_HOUR_SECONDS })
}

const USER_TOKEN = validToken('user')
const ADMIN_TOKEN = validToken('admin')
const EXPIRED_TOKEN = buildToken({ sub: USER_ID, role: 'user', exp: NOW_SECONDS })

function wrapper({ children }: { children: ReactNode }) {
  return <SessionProvider>{children}</SessionProvider>
}

function renderSession() {
  return renderHook(() => useSession(), { wrapper })
}

let fetchMock: FetchMock

beforeEach(() => {
  sessionStorage.clear()
  freezeClockAt(NOW)
  fetchMock = stubFetch()
})

afterEach(() => {
  restoreFetch()
  restoreRealClock()
})

async function receiveUnauthorized(code: string): Promise<void> {
  fetchMock.mockResolvedValue(errorResponse(401, code, 'Some message.'))
  await act(async () => {
    await expect(request('/api/bookings/me', { method: 'GET', token: USER_TOKEN })).rejects.toBeInstanceOf(
      ApiRequestError,
    )
  })
}

describe('SessionProvider', () => {
  it('UI-136 with nothing stored the user is signed out and the session is not expired', () => {
    const { result } = renderSession()

    expect(result.current.isAuthenticated).toBe(false)
    expect(result.current.role).toBeNull()
    expect(result.current.sessionExpired).toBe(false)
  })

  it.each([
    ['admin', ADMIN_TOKEN],
    ['user', USER_TOKEN],
  ] as const)('UI-137 a valid stored %s token signs the user in with that role', (role, token) => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, token)

    const { result } = renderSession()

    expect(result.current.isAuthenticated).toBe(true)
    expect(result.current.role).toBe(role)
  })

  it('UI-138 an expired stored token at mount signs the user out and is removed', () => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, EXPIRED_TOKEN)

    const { result } = renderSession()

    expect(result.current.isAuthenticated).toBe(false)
    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBeNull()
  })

  it('UI-139 signIn stores the token and signs the user in with its role', () => {
    const { result } = renderSession()

    act(() => {
      result.current.signIn(ADMIN_TOKEN)
    })

    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBe(ADMIN_TOKEN)
    expect(result.current.isAuthenticated).toBe(true)
    expect(result.current.role).toBe('admin')
    expect(result.current.sessionExpired).toBe(false)
  })

  it('UI-140 signOut clears the stored token and the state without marking the session expired', () => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, USER_TOKEN)
    const { result } = renderSession()

    act(() => {
      result.current.signOut()
    })

    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBeNull()
    expect(result.current.isAuthenticated).toBe(false)
    expect(result.current.role).toBeNull()
    expect(result.current.sessionExpired).toBe(false)
  })

  it('UI-141 a 401 UNAUTHORIZED from request ends the session as expired', async () => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, USER_TOKEN)
    const { result } = renderSession()

    await receiveUnauthorized('UNAUTHORIZED')

    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBeNull()
    expect(result.current.isAuthenticated).toBe(false)
    expect(result.current.role).toBeNull()
    expect(result.current.sessionExpired).toBe(true)
  })

  it('UI-142 a 401 INVALID_CREDENTIALS from request leaves the session unchanged', async () => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, USER_TOKEN)
    const { result } = renderSession()

    await receiveUnauthorized('INVALID_CREDENTIALS')

    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBe(USER_TOKEN)
    expect(result.current.isAuthenticated).toBe(true)
    expect(result.current.role).toBe('user')
    expect(result.current.sessionExpired).toBe(false)
  })

  it('UI-143 signIn after an expiry resets sessionExpired to false', async () => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, USER_TOKEN)
    const { result } = renderSession()
    await receiveUnauthorized('UNAUTHORIZED')
    expect(result.current.sessionExpired).toBe(true)

    act(() => {
      result.current.signIn(USER_TOKEN)
    })

    expect(result.current.sessionExpired).toBe(false)
    expect(result.current.isAuthenticated).toBe(true)
  })

  it('UI-145 after unmount a 401 UNAUTHORIZED no longer clears the stored token', async () => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, USER_TOKEN)
    const { unmount } = renderSession()

    unmount()
    await receiveUnauthorized('UNAUTHORIZED')

    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBe(USER_TOKEN)
  })
})

describe('useSession', () => {
  it('UI-144 throws an error naming SessionProvider when used outside one', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    expect(() => renderHook(() => useSession())).toThrow(/SessionProvider/)
  })
})
