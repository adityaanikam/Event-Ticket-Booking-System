import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { SessionProvider } from '../auth/SessionProvider'
import { ENTER_EMAIL, ENTER_PASSWORD, PASSWORD_TOO_LONG, PASSWORD_TOO_SHORT } from '../domain/credentials'
import { restoreFetch, stubFetch, type FetchMock } from '../test/fetchMock'
import { RegisterPage } from './RegisterPage'

const VALID_EMAIL = 'ada@example.com'
const SUBMIT_BUTTON = 'Register'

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
        <RegisterPage />
      </MemoryRouter>
    </SessionProvider>,
  )
}

/** Asserts the element is there, so a missing element fails as an assertion rather than a throw. */
function present<T extends HTMLElement>(element: T | null): T {
  expect(element).not.toBeNull()
  return element as T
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
})
