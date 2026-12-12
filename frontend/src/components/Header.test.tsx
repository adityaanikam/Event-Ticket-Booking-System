import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { SESSION_TOKEN_KEY } from '../auth/session'
import { SessionProvider } from '../auth/SessionProvider'
import { buildToken } from '../test/token'
import { Header } from './Header'

const ONE_HOUR_SECONDS = 3600
const LOGIN_MARKER = 'Login page'

function signInAs(role: 'admin' | 'user') {
  const exp = Math.floor(Date.now() / 1000) + ONE_HOUR_SECONDS
  const token = buildToken({ sub: '6f1c2d3e-0000-4000-8000-000000000001', role, exp })
  sessionStorage.setItem(SESSION_TOKEN_KEY, token)
}

function renderHeaderAt(path: string) {
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={[path]}>
        <Header />
        <Routes>
          <Route path="/login" element={<p>{LOGIN_MARKER}</p>} />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>
    </SessionProvider>,
  )
}

function link(name: string) {
  return screen.queryByRole('link', { name })
}

function logOutButton() {
  return screen.queryByRole('button', { name: 'Log out' })
}

beforeEach(() => {
  sessionStorage.clear()
})

describe('Header', () => {
  it('UI-179 a signed-in user sees the main links and a log out button', () => {
    signInAs('user')

    renderHeaderAt('/')

    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeNull()
    expect(link('Events')?.getAttribute('href')).toBe('/')
    expect(link('My bookings')?.getAttribute('href')).toBe('/bookings')
    expect(logOutButton()).not.toBeNull()
  })

  it('UI-180 an admin gets the admin link', () => {
    signInAs('admin')

    renderHeaderAt('/')

    expect(link('Admin')?.getAttribute('href')).toBe('/admin')
  })

  it('UI-180 a user with role user gets no admin link', () => {
    signInAs('user')

    renderHeaderAt('/')

    expect(link('Events')).not.toBeNull()
    expect(link('Admin')).toBeNull()
  })

  it('UI-182 only the link for the current page is marked current', () => {
    signInAs('admin')

    renderHeaderAt('/bookings')

    expect(link('My bookings')?.getAttribute('aria-current')).toBe('page')
    expect(link('Events')?.getAttribute('aria-current')).toBeNull()
    expect(link('Admin')?.getAttribute('aria-current')).toBeNull()
  })

  it('UI-180 a signed-in token without a role gets no admin link', () => {
    const exp = Math.floor(Date.now() / 1000) + ONE_HOUR_SECONDS
    sessionStorage.setItem(SESSION_TOKEN_KEY, buildToken({ sub: '6f1c2d3e-0000-4000-8000-000000000001', exp }))

    renderHeaderAt('/')

    expect(link('Events')).not.toBeNull()
    expect(link('Admin')).toBeNull()
  })

  it.each([
    ['/', 'Events'],
    ['/admin', 'Admin'],
  ])('UI-182 on %s the %s link is marked current', (path, name) => {
    signInAs('admin')

    renderHeaderAt(path)

    expect(link(name)?.getAttribute('aria-current')).toBe('page')
  })

  it('UI-07 logging out clears the token and goes to login', async () => {
    signInAs('user')
    renderHeaderAt('/')

    const button = logOutButton()
    expect(button).not.toBeNull()
    await userEvent.click(button as HTMLElement)

    expect(screen.queryByText(LOGIN_MARKER)).not.toBeNull()
    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBeNull()
    expect(logOutButton()).toBeNull()
  })

  it('UI-181 a signed-out user gets no navigation links and no log out button', () => {
    renderHeaderAt('/')

    expect(link('Events')).toBeNull()
    expect(link('My bookings')).toBeNull()
    expect(link('Admin')).toBeNull()
    expect(logOutButton()).toBeNull()
  })
})
