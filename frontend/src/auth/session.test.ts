import { freezeClockAt, restoreRealClock } from '../test/clock'
import { buildToken } from '../test/token'
import { clearSession, getRole, getToken, SESSION_TOKEN_KEY, setToken } from './session'

const NOW = '2026-06-15T12:00:00Z'
const NOW_SECONDS = new Date(NOW).getTime() / 1000
const ONE_HOUR_SECONDS = 3600
const USER_ID = '6f1c2d3e-0000-4000-8000-000000000001'

const VALID_USER_TOKEN = buildToken({ sub: USER_ID, role: 'user', exp: NOW_SECONDS + ONE_HOUR_SECONDS })
const VALID_ADMIN_TOKEN = buildToken({ sub: USER_ID, role: 'admin', exp: NOW_SECONDS + ONE_HOUR_SECONDS })
const EXPIRED_TOKEN = buildToken({ sub: USER_ID, role: 'admin', exp: NOW_SECONDS })
const MALFORMED_TOKEN = 'not-a-token'

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  freezeClockAt(NOW)
})

afterEach(restoreRealClock)

describe('session', () => {
  it('UI-126 getToken returns null when nothing is stored', () => {
    expect(getToken()).toBeNull()
  })

  it('UI-127 setToken stores the token in sessionStorage under the exported key and nothing in localStorage', () => {
    setToken(VALID_USER_TOKEN)

    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBe(VALID_USER_TOKEN)
    expect(localStorage.length).toBe(0)
  })

  it('UI-128 getToken returns the stored token while it has not expired', () => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, VALID_USER_TOKEN)

    expect(getToken()).toBe(VALID_USER_TOKEN)
  })

  it('UI-129 getToken returns null and removes the stored token when it has expired', () => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, EXPIRED_TOKEN)

    expect(getToken()).toBeNull()
    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBeNull()
  })

  it('UI-130 getToken returns null and removes the stored value when it is malformed', () => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, MALFORMED_TOKEN)

    expect(getToken()).toBeNull()
    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBeNull()
  })

  it('UI-131 clearSession removes the stored token', () => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, VALID_USER_TOKEN)

    clearSession()

    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBeNull()
  })

  it('UI-132 getRole returns the role of the current token', () => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, VALID_ADMIN_TOKEN)

    expect(getRole()).toBe('admin')
  })

  it.each([
    ['no token is stored', null],
    ['the token has expired', EXPIRED_TOKEN],
    ['the token is malformed', MALFORMED_TOKEN],
  ])('UI-132 getRole returns null when %s', (_, stored) => {
    if (stored !== null) {
      sessionStorage.setItem(SESSION_TOKEN_KEY, stored)
    }

    expect(getRole()).toBeNull()
  })

  it('UI-133 calling setToken twice keeps only the last token', () => {
    setToken(VALID_USER_TOKEN)
    setToken(VALID_ADMIN_TOKEN)

    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBe(VALID_ADMIN_TOKEN)
    expect(sessionStorage.length).toBe(1)
  })

  it.each([
    ['expired', EXPIRED_TOKEN],
    ['malformed', MALFORMED_TOKEN],
  ])('UI-134 getRole removes a stored token that is %s', (_, stored) => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, stored)

    getRole()

    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBeNull()
  })

  it('UI-135 clearSession leaves other sessionStorage entries in place', () => {
    sessionStorage.setItem('unrelated', 'keep me')
    sessionStorage.setItem(SESSION_TOKEN_KEY, VALID_USER_TOKEN)

    clearSession()

    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBeNull()
    expect(sessionStorage.getItem('unrelated')).toBe('keep me')
  })
})
