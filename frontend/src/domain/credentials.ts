export type CredentialErrors = { email?: string; password?: string }

export type CredentialCheck = { ok: true } | { ok: false; errors: CredentialErrors }

export const ENTER_EMAIL = 'Enter your email.'
export const INVALID_EMAIL = 'Enter a valid email address.'
export const ENTER_PASSWORD = 'Enter your password.'
export const PASSWORD_TOO_SHORT = 'Use at least 8 characters.'
export const PASSWORD_TOO_LONG = 'That password is too long (72 bytes at most).'

const MIN_PASSWORD_CHARACTERS = 8
// bcrypt uses only the first 72 bytes, so registration rejects longer passwords (D-50).
const MAX_PASSWORD_BYTES = 72

export function validateRegistration(email: string, password: string): CredentialCheck {
  return toCheck(registrationEmailError(email.trim()), registrationPasswordError(password))
}

export function validateLogin(email: string, password: string): CredentialCheck {
  return toCheck(
    email.trim() === '' ? ENTER_EMAIL : undefined,
    password === '' ? ENTER_PASSWORD : undefined,
  )
}

function registrationEmailError(email: string): string | undefined {
  if (email === '') return ENTER_EMAIL
  return hasEmailShape(email) ? undefined : INVALID_EMAIL
}

// Deliberately looser than the backend's EmailStr; the server's 422 covers the rest (UI-108).
function hasEmailShape(email: string): boolean {
  const parts = email.split('@')
  if (parts.length !== 2) return false
  const [local = '', domain = ''] = parts
  return local !== '' && hasDotWithTextOnBothSides(domain)
}

function hasDotWithTextOnBothSides(domain: string): boolean {
  return /.\../.test(domain)
}

function registrationPasswordError(password: string): string | undefined {
  if (password === '') return ENTER_PASSWORD
  if (codePointCount(password) < MIN_PASSWORD_CHARACTERS) return PASSWORD_TOO_SHORT
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) return PASSWORD_TOO_LONG
  return undefined
}

// Array.from iterates by code point, so an emoji counts once, not as two UTF-16 units.
function codePointCount(text: string): number {
  return Array.from(text).length
}

function toCheck(emailError: string | undefined, passwordError: string | undefined): CredentialCheck {
  const errors: CredentialErrors = {}
  if (emailError !== undefined) errors.email = emailError
  if (passwordError !== undefined) errors.password = passwordError
  return Object.keys(errors).length === 0 ? { ok: true } : { ok: false, errors }
}
