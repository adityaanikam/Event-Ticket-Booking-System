import { useId, useState, type SubmitEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { register } from '../api/auth'
import { validateRegistration, type CredentialErrors } from '../domain/credentials'

function errorProps(error: string | undefined, messageId: string) {
  return error === undefined ? {} : { 'aria-invalid': true, 'aria-describedby': messageId }
}

export function RegisterPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<CredentialErrors>({})
  const [pending, setPending] = useState(false)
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
    setPending(true)
    void submitRegistration(email.trim(), password)
  }

  async function submitRegistration(trimmedEmail: string, untouchedPassword: string) {
    try {
      await register(trimmedEmail, untouchedPassword)
      void navigate('/login', { replace: true })
    } catch {
      setPending(false)
    }
  }

  return (
    <main>
      <h1>Create an account</h1>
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
            autoComplete="new-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
            }}
            {...errorProps(errors.password, passwordErrorId)}
          />
          {errors.password !== undefined && <p id={passwordErrorId}>{errors.password}</p>}
        </div>
        <button type="submit" disabled={pending}>
          Register
        </button>
      </form>
      <p>
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </main>
  )
}
