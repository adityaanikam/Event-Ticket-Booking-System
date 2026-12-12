import { useId, useState, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { register } from '../api/auth'
import { ApiRequestError } from '../api/client'
import { validateRegistration, type CredentialErrors } from '../domain/credentials'
import { formStyles } from '../components/formStyles'
import { messageForError, type ApiFailure } from '../domain/errors'

const UNKNOWN_FAILURE: ApiFailure = { kind: 'api', code: 'UNKNOWN_ERROR' }

function errorProps(error: string | undefined, messageId: string) {
  return error === undefined ? {} : { 'aria-invalid': true, 'aria-describedby': messageId }
}

export function RegisterPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<CredentialErrors>({})
  const [pending, setPending] = useState(false)
  const [failureMessage, setFailureMessage] = useState<string | null>(null)
  const navigate = useNavigate()
  const id = useId()
  const emailId = `${id}-email`
  const emailErrorId = `${id}-email-error`
  const passwordId = `${id}-password`
  const passwordErrorId = `${id}-password-error`

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    // A submit that bypasses the disabled button must not send a second request.
    if (pending) {
      return
    }
    const check = validateRegistration(email, password)
    setErrors(check.ok ? {} : check.errors)
    if (!check.ok) {
      return
    }
    setFailureMessage(null)
    setPending(true)
    void submitRegistration(email.trim(), password)
  }

  async function submitRegistration(trimmedEmail: string, untouchedPassword: string) {
    try {
      await register(trimmedEmail, untouchedPassword)
      void navigate('/login', { replace: true })
    } catch (error) {
      setFailureMessage(messageForError(error instanceof ApiRequestError ? error.failure : UNKNOWN_FAILURE))
      setPending(false)
    }
  }

  return (
    <main className={formStyles.page}>
      <h1 className={formStyles.title}>Create an account</h1>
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
            autoComplete="new-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
            }}
            {...errorProps(errors.password, passwordErrorId)}
          />
          {errors.password !== undefined && <p id={passwordErrorId} className={formStyles.error}>{errors.password}</p>}
        </div>
        <button type="submit" disabled={pending} className={formStyles.button}>
          Register
        </button>
      </form>
      <p className={formStyles.footer}>
        Already have an account? <Link className={formStyles.link} to="/login">Log in</Link>
      </p>
    </main>
  )
}
