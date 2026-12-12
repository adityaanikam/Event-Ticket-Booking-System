import type { Session } from './sessionContext'

export function useSession(): Session {
  return {
    isAuthenticated: undefined as never,
    role: undefined as never,
    sessionExpired: undefined as never,
    signIn: () => undefined,
    signOut: () => undefined,
  }
}
