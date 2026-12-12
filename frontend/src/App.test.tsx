import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { App } from './App'
import { SESSION_TOKEN_KEY } from './auth/session'
import { jsonResponse, restoreFetch, stubFetch } from './test/fetchMock'
import { buildToken } from './test/token'

const ONE_HOUR_SECONDS = 3600

function signIn(role: 'user' | 'admin' = 'user') {
  const exp = Math.floor(Date.now() / 1000) + ONE_HOUR_SECONDS
  const token = buildToken({ sub: '6f1c2d3e-0000-4000-8000-000000000001', role, exp })
  sessionStorage.setItem(SESSION_TOKEN_KEY, token)
}

function renderAppAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

function heading(name: string) {
  return screen.queryByRole('heading', { name })
}

beforeEach(() => {
  sessionStorage.clear()
})

describe('App', () => {
  it('UI-183 /login serves the login page', () => {
    renderAppAt('/login')

    expect(heading('Log in')).not.toBeNull()
  })

  it('UI-183 /register serves the register page', () => {
    renderAppAt('/register')

    expect(heading('Create an account')).not.toBeNull()
  })

  it('UI-184 a signed-out visitor to / lands on login', () => {
    renderAppAt('/')

    expect(heading('Log in')).not.toBeNull()
  })

  it('UI-185 a signed-in user on / sees the header', () => {
    signIn()

    renderAppAt('/')

    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeNull()
    expect(heading('Log in')).toBeNull()
  })

  it('UI-230 /bookings serves My Bookings to a signed-in user only', async () => {
    renderAppAt('/bookings')
    expect(heading('Log in')).not.toBeNull()
    cleanup()

    signIn()
    stubFetch().mockResolvedValue(jsonResponse(200, []))

    try {
      renderAppAt('/bookings')

      expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeNull()
      expect(await screen.findByText('You have no bookings')).toBeInTheDocument()
    } finally {
      restoreFetch()
    }
  })

  it('UI-204 a signed-in user on / sees the header and the events', async () => {
    signIn()
    stubFetch().mockResolvedValue(
      jsonResponse(200, [
        {
          id: '1',
          event_code: 'JAZZ',
          name: 'Jazz Night',
          venue: 'Prithvi Theatre',
          category: 'Music',
          starts_at: '2099-12-31T20:00:00Z',
          ticket_price: '1500.00',
          seats_available: 120,
        },
      ]),
    )

    try {
      renderAppAt('/')

      expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeNull()
      await waitFor(() => {
        expect(heading('Jazz Night')).not.toBeNull()
      })
    } finally {
      restoreFetch()
    }
  })

  it('UI-242 /admin serves the admin events page to admins only', async () => {
    stubFetch().mockImplementation(() => Promise.resolve(jsonResponse(200, [])))

    try {
      signIn('admin')
      renderAppAt('/admin')

      expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeNull()
      expect(await screen.findByText('No upcoming events')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Admin' })).toHaveAttribute('aria-current', 'page')
      cleanup()

      signIn('user')
      renderAppAt('/admin')

      expect(screen.getByRole('link', { name: 'Events' })).toHaveAttribute('aria-current', 'page')
      cleanup()

      sessionStorage.clear()
      renderAppAt('/admin')

      expect(heading('Log in')).not.toBeNull()
    } finally {
      restoreFetch()
    }
  })

  it('UI-263 the skip link is the first tab stop and targets main', async () => {
    stubFetch().mockImplementation(() => Promise.resolve(jsonResponse(200, [])))

    try {
      signIn('admin')
      for (const path of ['/', '/bookings', '/admin']) {
        renderAppAt(path)

        await userEvent.tab()

        const link = document.activeElement
        expect(link?.textContent, `first tab stop on ${path}`).toBe('Skip to content')
        const main = screen.getByRole('main')
        expect(link).toHaveAttribute('href', `#${main.id}`)
        expect(main.id).not.toBe('')
        expect(main).toHaveAttribute('tabindex', '-1')
        cleanup()
      }
    } finally {
      restoreFetch()
    }
  })

  it('UI-264 a signed-in user on /login is sent to /', () => {
    signIn()
    stubFetch().mockImplementation(() => Promise.resolve(jsonResponse(200, [])))

    try {
      renderAppAt('/login')

      expect(heading('Log in')).toBeNull()
      expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeNull()
    } finally {
      restoreFetch()
    }
  })
})
