import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { API_URL } from '../api/config'
import { SESSION_TOKEN_KEY } from '../auth/session'
import { SessionProvider } from '../auth/SessionProvider'
import { ENTER_EMAIL, ENTER_PASSWORD, PASSWORD_TOO_LONG, PASSWORD_TOO_SHORT } from '../domain/credentials'
import { messageForError, type ApiFailure } from '../domain/errors'
import { errorResponse, jsonResponse, onlyFetchCall, restoreFetch, stubFetch, type FetchMock } from '../test/fetchMock'
import { RegisterPage } from './RegisterPage'

const VALID_EMAIL = 'ada@example.com'
const SUBMIT_BUTTON = 'Register'
const LOGIN_MARKER = 'Login page'
const PASSWORD_WITH_SPACES = '  correct horse  '
const EMAIL_TAKEN_MESSAGE = 'An account with this email already exists.'
const EMAIL_TAKEN: ApiFailure = { kind: 'api', code: 'EMAIL_TAKEN', message: EMAIL_TAKEN_MESSAGE }

function emailTakenResponse(): Response {
  return errorResponse(409, 'EMAIL_TAKEN', EMAIL_TAKEN_MESSAGE)
}

function createdResponse(): Response {
  return jsonResponse(201, { id: '6f1c2d3e-0000-4000-8000-000000000001', email: VALID_EMAIL, is_admin: false })
}

/** Makes fetch hang until the returned function is called with a response. */
function holdResponse(): (response: Response) => void {
  let respond: (response: Response) => void = () => undefined
  fetchMock.mockReturnValue(
    new Promise<Response>((resolve) => {
      respond = resolve
    }),
  )
  return (response) => {
    respond(response)
  }
}

async function release(respond: (response: Response) => void): Promise<void> {
  await act(async () => {
    respond(createdResponse())
    await Promise.resolve()
  })
}

let fetchMock: FetchMock

beforeEach(() => {
  sessionStorage.clear()
  fetchMock = stubFetch()
})

afterEach(restoreFetch)

function renderRegisterPage() {
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<p>{LOGIN_MARKER}</p>} />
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

function waitForAlert(text: string): Promise<HTMLElement> {
  return waitFor(() => {
    const alert = present(screen.queryByRole('alert'))
    expect(alert).toHaveTextContent(text)
    return alert
  })
}

async function submitRegistration({ email, password }: { email?: string; password?: string }) {
  const user = userEvent.setup()
  if (email !== undefined) {
    await user.type(present(screen.queryByLabelText('Email')), email)
  }
  if (password !== undefined) {
    await user.type(present(screen.queryByLabelText('Password')), password)
  }
  await user.click(present(screen.queryByRole('button', { name: SUBMIT_BUTTON })))
}

describe('RegisterPage', () => {
  it('UI-01 UI-165 shows labelled email and password fields, a submit button and a login link', () => {
    renderRegisterPage()

    expect(screen.queryByLabelText('Email')).not.toBeNull()
    expect(screen.queryByLabelText('Password')).toHaveAttribute('type', 'password')
    expect(screen.queryByRole('button', { name: SUBMIT_BUTTON })).not.toBeNull()
    expect(screen.queryByRole('link', { name: /log in/i })).not.toBeNull()
  })

  it('UI-166 a whitespace-only email and an empty password show both messages and send no request', async () => {
    renderRegisterPage()

    await submitRegistration({ email: '   ' })

    expect(screen.queryByText(ENTER_EMAIL)).not.toBeNull()
    expect(screen.queryByText(ENTER_PASSWORD)).not.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('UI-167 a field with an error points at its message and a field without one has no error attributes', async () => {
    renderRegisterPage()

    await submitRegistration({ email: VALID_EMAIL })

    const password = present(screen.queryByLabelText('Password'))
    const passwordMessage = present(screen.queryByText(ENTER_PASSWORD))
    expect(password).toHaveAttribute('aria-invalid', 'true')
    expect(passwordMessage.id).not.toBe('')
    expect(password).toHaveAttribute('aria-describedby', passwordMessage.id)

    const email = present(screen.queryByLabelText('Email'))
    expect(email).not.toHaveAttribute('aria-invalid')
    expect(email).not.toHaveAttribute('aria-describedby')
  })

  it.each([
    { what: '7 ASCII characters', password: 'abcdefg', tooShort: true },
    { what: '7 emoji (7 code points, 14 UTF-16 units)', password: '😀'.repeat(7), tooShort: true },
    { what: '8 emoji (8 code points)', password: '😀'.repeat(8), tooShort: false },
  ])('UI-02 a password of $what is checked by code points and sends no request', async ({ password, tooShort }) => {
    renderRegisterPage()

    await submitRegistration({ email: '   ', password })

    expect(screen.queryByText(ENTER_EMAIL)).not.toBeNull()
    expect(screen.queryByText(PASSWORD_TOO_SHORT) !== null).toBe(tooShort)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    { what: '25 three-byte characters (75 bytes)', password: '€'.repeat(25) },
    { what: '73 ASCII characters', password: 'a'.repeat(73) },
  ])('UI-168 a password of $what shows the 72-byte message and sends no request', async ({ password }) => {
    renderRegisterPage()

    await submitRegistration({ email: VALID_EMAIL, password })

    expect(screen.queryByText(PASSWORD_TOO_LONG)).not.toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('UI-169 surrounding spaces count towards the password length, so it is not trimmed', async () => {
    renderRegisterPage()

    await submitRegistration({ email: '   ', password: ' abcdef ' })

    expect(screen.queryByText(ENTER_EMAIL)).not.toBeNull()
    expect(screen.queryByText(PASSWORD_TOO_SHORT)).toBeNull()
  })

  it('UI-170 a valid submit sends one POST /api/auth/register with the email trimmed and the password untouched', async () => {
    fetchMock.mockResolvedValue(createdResponse())
    renderRegisterPage()

    await submitRegistration({ email: `  ${VALID_EMAIL}  `, password: PASSWORD_WITH_SPACES })

    const { url, init } = onlyFetchCall(fetchMock)
    expect(url).toBe(`${API_URL}/api/auth/register`)
    expect(init.method).toBe('POST')
    expect(typeof init.body).toBe('string')
    expect(JSON.parse(init.body as string)).toEqual({ email: VALID_EMAIL, password: PASSWORD_WITH_SPACES })
  })

  it('UI-171 while the request is pending the button is disabled and a second click or Enter sends nothing', async () => {
    const respond = holdResponse()
    renderRegisterPage()
    await submitRegistration({ email: VALID_EMAIL, password: PASSWORD_WITH_SPACES })
    const user = userEvent.setup()

    const button = present(screen.queryByRole('button', { name: SUBMIT_BUTTON }))
    expect(button).toBeDisabled()
    await user.click(button)
    await user.type(present(screen.queryByLabelText('Password')), '{Enter}')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    await release(respond)
  })

  it('UI-171 a submit event fired directly on the form while pending sends no second request', async () => {
    const respond = holdResponse()
    renderRegisterPage()
    await submitRegistration({ email: VALID_EMAIL, password: PASSWORD_WITH_SPACES })

    fireEvent.submit(present(present(screen.queryByLabelText('Email')).closest('form')))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    await release(respond)
  })

  it('UI-03 a successful registration goes to the login page without signing in', async () => {
    fetchMock.mockResolvedValue(createdResponse())
    renderRegisterPage()

    await submitRegistration({ email: VALID_EMAIL, password: PASSWORD_WITH_SPACES })

    await waitFor(() => {
      expect(screen.queryByText(LOGIN_MARKER)).not.toBeNull()
    })
    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBeNull()
  })

  it('UI-04 UI-172 a 409 EMAIL_TAKEN shows an alert above the form and stays on the register page signed out', async () => {
    fetchMock.mockResolvedValue(emailTakenResponse())
    renderRegisterPage()

    await submitRegistration({ email: VALID_EMAIL, password: PASSWORD_WITH_SPACES })

    const alert = await waitForAlert(messageForError(EMAIL_TAKEN))
    const form = present(present(screen.queryByLabelText('Email')).closest('form'))
    expect(alert.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText(LOGIN_MARKER)).toBeNull()
    expect(sessionStorage.getItem(SESSION_TOKEN_KEY)).toBeNull()
  })

  const VALIDATION_MESSAGE = 'body.email: value is not a valid email address'
  const SERVER_INTERNAL_MESSAGE = 'Traceback: database pool exhausted'

  it.each([
    {
      id: 'UI-173',
      what: 'a 422 VALIDATION_ERROR shows the server message',
      respond: () => {
        fetchMock.mockResolvedValue(errorResponse(422, 'VALIDATION_ERROR', VALIDATION_MESSAGE))
      },
      failure: { kind: 'api', code: 'VALIDATION_ERROR', message: VALIDATION_MESSAGE } as ApiFailure,
      hiddenServerText: undefined,
    },
    {
      id: 'UI-174',
      what: 'a 500 INTERNAL_ERROR shows the fixed message, not the server text',
      respond: () => {
        fetchMock.mockResolvedValue(errorResponse(500, 'INTERNAL_ERROR', SERVER_INTERNAL_MESSAGE))
      },
      failure: { kind: 'api', code: 'INTERNAL_ERROR', message: SERVER_INTERNAL_MESSAGE } as ApiFailure,
      hiddenServerText: SERVER_INTERNAL_MESSAGE,
    },
    {
      id: 'UI-175',
      what: 'a network failure shows the network message',
      respond: () => {
        fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
      },
      failure: { kind: 'network' } as ApiFailure,
      hiddenServerText: undefined,
    },
  ])('$id $what', async ({ respond, failure, hiddenServerText }) => {
    respond()
    renderRegisterPage()

    await submitRegistration({ email: VALID_EMAIL, password: PASSWORD_WITH_SPACES })

    await waitForAlert(messageForError(failure))
    if (hiddenServerText !== undefined) {
      expect(screen.queryByText(hiddenServerText)).toBeNull()
    }
  })

  it('UI-176 UI-177 UI-178 UI-03 after a failure the button is enabled again, old messages clear, and a successful retry goes to login', async () => {
    renderRegisterPage()
    await submitRegistration({})
    expect(screen.queryByText(ENTER_EMAIL)).not.toBeNull()

    fetchMock.mockResolvedValueOnce(emailTakenResponse())
    await submitRegistration({ email: VALID_EMAIL, password: PASSWORD_WITH_SPACES })

    await waitForAlert(messageForError(EMAIL_TAKEN))
    expect(screen.queryByText(ENTER_EMAIL)).toBeNull()
    expect(screen.queryByText(ENTER_PASSWORD)).toBeNull()
    for (const label of ['Email', 'Password']) {
      const field = present(screen.queryByLabelText(label))
      expect(field).not.toHaveAttribute('aria-invalid')
      expect(field).not.toHaveAttribute('aria-describedby')
    }
    const button = present(screen.queryByRole('button', { name: SUBMIT_BUTTON }))
    expect(button).toBeEnabled()

    const respond = holdResponse()
    await userEvent.setup().click(button)

    expect(screen.queryByRole('alert')).toBeNull()
    await release(respond)
    await waitFor(() => {
      expect(screen.queryByText(LOGIN_MARKER)).not.toBeNull()
    })
  })
})
