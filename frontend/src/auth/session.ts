import { isTokenExpired, roleFromToken, type Role } from '../domain/token'

export const SESSION_TOKEN_KEY = 'ticketing.token'

export function getToken(): string | null {
  const token = sessionStorage.getItem(SESSION_TOKEN_KEY)
  if (token === null) {
    return null
  }
  if (isTokenExpired(token, new Date())) {
    clearSession()
    return null
  }
  return token
}

export function setToken(token: string): void {
  sessionStorage.setItem(SESSION_TOKEN_KEY, token)
}

export function clearSession(): void {
  sessionStorage.removeItem(SESSION_TOKEN_KEY)
}

export function getRole(): Role | null {
  const token = getToken()
  return token === null ? null : roleFromToken(token)
}
