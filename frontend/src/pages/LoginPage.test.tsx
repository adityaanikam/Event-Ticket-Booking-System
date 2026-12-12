import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { API_URL } from '../api/config'
import { SESSION_TOKEN_KEY } from '../auth/session'
import { SessionProvider } from '../auth/SessionProvider'
import { ENTER_EMAIL, ENTER_PASSWORD } from '../domain/credentials'
import { jsonResponse, onlyFetchCall, restoreFetch, stubFetch, type FetchMock } from '../test/fetchMock'
import { buildToken } from '../test/token'
import { LoginPage } from './LoginPage'

const WHITESPACE = '   '
const DASHBOARD_MARKER = 'Dashboard page'
const EMAIL = 'ada@example.com'
const PASSWORD = 'correct horse'
const ONE_HOUR_SECONDS = 3600

function accessToken(): string {
  const exp = Math.floor(Date.now() / 1000) + ONE_HOUR_SECONDS
  return buildToken({ sub: '6f1c2d3e-0000-4000-8000-000000000001', role: 'user', exp })
}

function tokenResponse(token: string): Response {
  return jsonResponse(200, { access_token: token, token_type: 'bearer' })
}

let fetchMock: FetchMock

beforeEach(() => {
  sessionStorage.clear()
  fetchMock = stubFetch()
})

afterEach(restoreFetch)

function renderLoginPage() {
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<p>{DASHBOARD_MARKER}</p>} />
        </Routes>
      </MemoryRouter>
    </SessionProvider>,
  )
}

/** Asserts the element is there, so a missing element fails as an assertion rather than a throw. */
function present<T extends HTMLElement>(element: T | null): T {
  expect(element).not.toBeNull()
  return element as T
}

async function submitLogin({ email, password }: { email?: string; password?: string }) {
  const user = userEvent.setup()
  if (email !== undefined) {
    await user.type(present(screen.queryByLabelText('Email')), email)
  }
  if (password !== undefined) {
    await user.type(present(screen.queryByLabelText('Password')), password)
  }
  await user.click(present(screen.queryByRole('button', { name: 'Log in' })))
}

describe('LoginPage', () => {
  it('UI-150 shows labelled email and password fields, a Log in button and a register link', () => {
    renderLoginPage()

    expect(screen.queryByLabelText('Email')).not.toBeNull()
    expect(screen.queryByLabelText('Password')).toHaveAttribute('type', 'password')
    expect(screen.queryByRole('button', { name: 'Log in' })).not.toBeNull()
    expect(screen.queryByRole('link', { name: /register/i })).not.toBeNull()
  })

  it('UI-151 submitting both fields empty shows both messages and sends no request', async () => {
    renderLoginPage()

    await submitLogin({})

    expect(screen.queryByText(ENTER_EMAIL)).not.toBeNull()
    expect(screen.queryByText(ENTER_PASSWORD)).not.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('UI-152 an email of only spaces counts as empty and sends no request', async () => {
    renderLoginPage()

    await submitLogin({ email: WHITESPACE, password: 'any-password' })

    expect(screen.queryByText(ENTER_EMAIL)).not.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('UI-153 a password of only spaces is not trimmed, so no password message is shown', async () => {
    renderLoginPage()

    await submitLogin({ email: WHITESPACE, password: WHITESPACE })

    expect(screen.queryByText(ENTER_EMAIL)).not.toBeNull()
    expect(screen.queryByText(ENTER_PASSWORD)).toBeNull()
  })

  it('UI-154 a field with an error points at its message and a field without one has no error attributes', async () => {
    renderLoginPage()

    await submitLogin({ email: WHITESPACE, password: 'any-password' })

    const email = present(screen.queryByLabelText('Email'))
    const emailMessage = present(screen.queryByText(ENTER_EMAIL))
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(emailMessage.id).not.toBe('')
    expect(email).toHaveAttribute('aria-describedby', emailMessage.id)

    const password = present(screen.queryByLabelText('Password'))
    expect(password).not.toHaveAttribute('aria-invalid')
    expect(password).not.toHaveAttribute('aria-describedby')
  })

  it('UI-155 a valid submit sends one POST /api/auth/login with the email trimmed and the password untouched', async () => {
    fetchMock.mockResolvedValue(tokenResponse(accessToken()))
    renderLoginPage()

    await submitLogin({ email: `  ${EMAIL}  `, password: `  ${PASSWORD}  ` })

    const { url, init } = onlyFetchCall(fetchMock)
    expect(url).toBe(`${API_URL}/api/auth/login`)
    expect(init.method).toBe('POST')
    expect(typeof init.body).toBe('string')
    expect(JSON.parse(init.body as string)).toEqual({ email: EMAIL, password: `  ${PASSWORD}  ` })
  })

  it('UI-156 while the request is pending the button is disabled and a second click or Enter sends nothing', async () => {
    let respond: (response: Response) => void = () => undefined
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        respond = resolve
      }),
    )
    renderLoginPage()
    await submitLogin({ email: EMAIL, password: PASSWORD })
    const user = userEvent.setup()

    const button = present(screen.queryByRole('button', { name: 'Log in' }))
    expect(button).toBeDisabled()
    await user.click(button)
    await user.type(present(screen.queryByLabelText('Password')), '{Enter}')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    await act(async () => {
      respond(tokenResponse(accessToken()))
      await Promise.resolve()
    })
  })

  it('UI-05 a successful login stores the token and lands on the dashboard', async () => {
    const token = accessToken()
    fetchMock.mockResolvedValue(tokenResponse(token))
    renderLoginPage()

    await submitLogin({ email: EMAIL, password: PASSWORD })

    await waitFor(() => {
      expect(screen.queryByText(DASHBOARD_MARKER)).not.toBeNull()
    })
    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBe(token)
  })
})
