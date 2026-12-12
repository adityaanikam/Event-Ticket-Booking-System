import { useId, useState, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { login } from '../api/auth'
import { ApiRequestError } from '../api/client'
import { useSession } from '../auth/useSession'
import { validateLogin, type CredentialErrors } from '../domain/credentials'
import { formStyles } from '../components/formStyles'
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
    <main className={formStyles.page}>
      <h1 className={formStyles.title}>Log in</h1>
      {sessionExpired && <p role="status" className={formStyles.notice}>{SESSION_EXPIRED_NOTICE}</p>}
      {failureMessage !== null && <p role="alert" className={formStyles.notice}>{failureMessage}</p>}
      <form noValidate onSubmit={handleSubmit} className={formStyles.form}>
        <div className={formStyles.field}>
          <label htmlFor={emailId}>Email</label>
          <input
            className={formStyles.input}
            id={emailId}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
            }}
            {...errorProps(errors.email, emailErrorId)}
          />
          {errors.email !== undefined && <p id={emailErrorId} className={formStyles.error}>{errors.email}</p>}
        </div>
        <div className={formStyles.field}>
          <label htmlFor={passwordId}>Password</label>
          <input
            className={formStyles.input}
            id={passwordId}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
            }}
            {...errorProps(errors.password, passwordErrorId)}
          />
          {errors.password !== undefined && <p id={passwordErrorId} className={formStyles.error}>{errors.password}</p>}
        </div>
        <button type="submit" disabled={pending} className={formStyles.button}>
          Log in
        </button>
      </form>
      <p className={formStyles.footer}>
        No account yet? <Link className={formStyles.link} to="/register">Register</Link>
      </p>
    </main>
  )
}
