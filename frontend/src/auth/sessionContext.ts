import { createContext } from 'react'
import type { Role } from '../domain/token'

export type Session = {
  isAuthenticated: boolean
  role: Role | null
  sessionExpired: boolean
  signIn: (token: string) => void
  signOut: () => void
}

export const SessionContext = createContext<Session | null>(null)
