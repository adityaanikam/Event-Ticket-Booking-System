import type { Role } from '../domain/token'

export const SESSION_TOKEN_KEY = 'ticketing.token'

export function getToken(): string | null {
  return undefined as never
}

export function setToken(_token: string): void {
  return undefined
}

export function clearSession(): void {
  return undefined
}

export function getRole(): Role | null {
  return undefined as never
}
