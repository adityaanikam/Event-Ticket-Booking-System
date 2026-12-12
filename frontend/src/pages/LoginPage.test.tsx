import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { ApiRequestError, request } from '../api/client'
import { API_URL } from '../api/config'
import { SESSION_TOKEN_KEY } from '../auth/session'
import { SessionProvider } from '../auth/SessionProvider'
import { ENTER_EMAIL, ENTER_PASSWORD } from '../domain/credentials'
import { messageForError, type ApiFailure } from '../domain/errors'
import { SESSION_EXPIRED_NOTICE } from '../domain/notices'
import {
  errorResponse,
  jsonResponse,
  onlyFetchCall,
  restoreFetch,
  stubFetch,
  type FetchMock,
} from '../test/fetchMock'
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

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password.'
const INVALID_CREDENTIALS: ApiFailure = { kind: 'api', code: 'INVALID_CREDENTIALS', message: INVALID_CREDENTIALS_MESSAGE }

function invalidCredentialsResponse(): Response {
  return errorResponse(401, 'INVALID_CREDENTIALS', INVALID_CREDENTIALS_MESSAGE)
}

function waitForAlert(text: string): Promise<HTMLElement> {
  return waitFor(() => {
    const alert = present(screen.queryByRole('alert'))
    expect(alert).toHaveTextContent(text)
    return alert
  })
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

  it('UI-156 a submit event fired directly on the form while pending sends no second request', async () => {
    let respond: (response: Response) => void = () => undefined
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        respond = resolve
      }),
    )
    renderLoginPage()
    await submitLogin({ email: EMAIL, password: PASSWORD })

    fireEvent.submit(present(present(screen.queryByLabelText('Email')).closest('form')))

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

  it('UI-157 a failed login shows its message in an alert placed before the form', async () => {
    fetchMock.mockResolvedValue(invalidCredentialsResponse())
    renderLoginPage()

    await submitLogin({ email: EMAIL, password: PASSWORD })

    const alert = await waitForAlert(messageForError(INVALID_CREDENTIALS))
    const form = present(present(screen.queryByLabelText('Email')).closest('form'))
    expect(alert.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('UI-06 a 401 INVALID_CREDENTIALS shows the message and leaves the user signed out on the login page', async () => {
    fetchMock.mockResolvedValue(invalidCredentialsResponse())
    renderLoginPage()

    await submitLogin({ email: EMAIL, password: PASSWORD })

    await waitForAlert(messageForError(INVALID_CREDENTIALS))
    expect(screen.queryByLabelText('Email')).not.toBeNull()
    expect(screen.queryByText(DASHBOARD_MARKER)).toBeNull()
    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBeNull()
  })

  const VALIDATION_MESSAGE = 'body.email: value is not a valid email address'
  const SERVER_INTERNAL_MESSAGE = 'Something went wrong. Please try again later.'

  it.each([
    {
      id: 'UI-158',
      what: 'a 422 VALIDATION_ERROR shows the server message',
      respond: () => {
        fetchMock.mockResolvedValue(errorResponse(422, 'VALIDATION_ERROR', VALIDATION_MESSAGE))
      },
      failure: { kind: 'api', code: 'VALIDATION_ERROR', message: VALIDATION_MESSAGE } as ApiFailure,
      hiddenServerText: undefined,
    },
    {
      id: 'UI-159',
      what: 'a 500 INTERNAL_ERROR shows the fixed message, not the server text',
      respond: () => {
        fetchMock.mockResolvedValue(errorResponse(500, 'INTERNAL_ERROR', SERVER_INTERNAL_MESSAGE))
      },
      failure: { kind: 'api', code: 'INTERNAL_ERROR', message: SERVER_INTERNAL_MESSAGE } as ApiFailure,
      hiddenServerText: SERVER_INTERNAL_MESSAGE,
    },
    {
      id: 'UI-160',
      what: 'a network failure shows the network message',
      respond: () => {
        fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
      },
      failure: { kind: 'network' } as ApiFailure,
      hiddenServerText: undefined,
    },
  ])('$id $what', async ({ respond, failure, hiddenServerText }) => {
    respond()
    renderLoginPage()

    await submitLogin({ email: EMAIL, password: PASSWORD })

    await waitForAlert(messageForError(failure))
    if (hiddenServerText !== undefined) {
      expect(screen.queryByText(hiddenServerText)).toBeNull()
    }
  })

  it('UI-161 UI-162 after a failure the button is enabled again, resubmitting clears the message, and a successful retry signs in', async () => {
    let respond: (response: Response) => void = () => undefined
    fetchMock.mockResolvedValueOnce(invalidCredentialsResponse()).mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        respond = resolve
      }),
    )
    renderLoginPage()
    await submitLogin({ email: EMAIL, password: PASSWORD })
    await waitForAlert(messageForError(INVALID_CREDENTIALS))
    const button = present(screen.queryByRole('button', { name: 'Log in' }))
    expect(button).toBeEnabled()

    await userEvent.setup().click(button)

    expect(screen.queryByRole('alert')).toBeNull()
    const token = accessToken()
    await act(async () => {
      respond(tokenResponse(token))
      await Promise.resolve()
    })
    await waitFor(() => {
      expect(screen.queryByText(DASHBOARD_MARKER)).not.toBeNull()
    })
    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBe(token)
  })

  it('UI-163 the session-expired notice appears only after a 401 UNAUTHORIZED ends the session', async () => {
    const token = accessToken()
    sessionStorage.setItem(SESSION_TOKEN_KEY, token)
    renderLoginPage()
    expect(screen.queryByRole('status')).toBeNull()
    fetchMock.mockResolvedValue(errorResponse(401, 'UNAUTHORIZED', 'A valid access token is required.'))

    await act(async () => {
      await expect(request('/api/bookings/me', { method: 'GET', token })).rejects.toBeInstanceOf(ApiRequestError)
    })

    expect(present(screen.queryByRole('status')).textContent).toBe(SESSION_EXPIRED_NOTICE)
  })

  it('UI-164 a later submit that passes validation removes the old field messages and their attributes', async () => {
    let respond: (response: Response) => void = () => undefined
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        respond = resolve
      }),
    )
    renderLoginPage()
    await submitLogin({})
    expect(screen.queryByText(ENTER_EMAIL)).not.toBeNull()

    await submitLogin({ email: EMAIL, password: PASSWORD })

    expect(screen.queryByText(ENTER_EMAIL)).toBeNull()
    expect(screen.queryByText(ENTER_PASSWORD)).toBeNull()
    for (const label of ['Email', 'Password']) {
      const field = present(screen.queryByLabelText(label))
      expect(field).not.toHaveAttribute('aria-invalid')
      expect(field).not.toHaveAttribute('aria-describedby')
    }
    await act(async () => {
      respond(tokenResponse(accessToken()))
      await Promise.resolve()
    })
  })
})
