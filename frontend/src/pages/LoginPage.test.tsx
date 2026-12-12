import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { SessionProvider } from '../auth/SessionProvider'
import { ENTER_EMAIL, ENTER_PASSWORD } from '../domain/credentials'
import { restoreFetch, stubFetch, type FetchMock } from '../test/fetchMock'
import { LoginPage } from './LoginPage'

const WHITESPACE = '   '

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
        <LoginPage />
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
})
