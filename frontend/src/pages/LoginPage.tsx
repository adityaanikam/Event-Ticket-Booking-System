import { useId, useState, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { login } from '../api/auth'
import { ApiRequestError } from '../api/client'
import { useSession } from '../auth/useSession'
import { validateLogin, type CredentialErrors } from '../domain/credentials'
import { messageForError, type ApiFailure } from '../domain/errors'
import { SESSION_EXPIRED_NOTICE } from '../domain/notices'

const UNKNOWN_FAILURE: ApiFailure = { kind: 'api', code: 'UNKNOWN_ERROR' }

function errorProps(error: string | undefined, messageId: string) {
  return error === undefined ? {} : { 'aria-invalid': true, 'aria-describedby': messageId }
}

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<CredentialErrors>({})
  const [pending, setPending] = useState(false)
  const [failureMessage, setFailureMessage] = useState<string | null>(null)
  const { signIn, sessionExpired } = useSession()
  const navigate = useNavigate()
  const id = useId()
  const emailId = `${id}-email`
  const emailErrorId = `${id}-email-error`
  const passwordId = `${id}-password`
  const passwordErrorId = `${id}-password-error`

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    // Enter in a field can submit without clicking the disabled button.
    if (pending) {
      return
    }
    const check = validateLogin(email, password)
    setErrors(check.ok ? {} : check.errors)
    if (!check.ok) {
      return
    }
    setFailureMessage(null)
    setPending(true)
    void submitCredentials(email.trim(), password)
  }

  async function submitCredentials(trimmedEmail: string, untouchedPassword: string) {
    try {
      const { access_token } = await login(trimmedEmail, untouchedPassword)
      signIn(access_token)
      void navigate('/', { replace: true })
    } catch (error) {
      setFailureMessage(messageForError(error instanceof ApiRequestError ? error.failure : UNKNOWN_FAILURE))
      setPending(false)
    }
  }

  return (
    <main>
      <h1>Log in</h1>
      {sessionExpired && <p role="status">{SESSION_EXPIRED_NOTICE}</p>}
      {failureMessage !== null && <p role="alert">{failureMessage}</p>}
      <form noValidate onSubmit={handleSubmit}>
        <div>
          <label htmlFor={emailId}>Email</label>
          <input
            id={emailId}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
            }}
            {...errorProps(errors.email, emailErrorId)}
          />
          {errors.email !== undefined && <p id={emailErrorId}>{errors.email}</p>}
        </div>
        <div>
          <label htmlFor={passwordId}>Password</label>
          <input
            id={passwordId}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
            }}
            {...errorProps(errors.password, passwordErrorId)}
          />
          {errors.password !== undefined && <p id={passwordErrorId}>{errors.password}</p>}
        </div>
        <button type="submit" disabled={pending}>
          Log in
        </button>
      </form>
      <p>
        No account yet? <Link to="/register">Register</Link>
      </p>
    </main>
  )
}
