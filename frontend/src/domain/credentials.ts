export type CredentialErrors = { email?: string; password?: string }

export type CredentialCheck = { ok: true } | { ok: false; errors: CredentialErrors }

export function validateRegistration(_email: string, _password: string): CredentialCheck {
  return undefined as never
}

export function validateLogin(_email: string, _password: string): CredentialCheck {
  return undefined as never
}
