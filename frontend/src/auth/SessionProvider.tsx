import { useEffect, useState, type ReactNode } from 'react'
import { setUnauthorizedHandler } from '../api/client'
import type { Role } from '../domain/token'
import { clearSession, getRole, getToken, setToken } from './session'
import { SessionContext } from './sessionContext'

type SessionState = {
  isAuthenticated: boolean
  role: Role | null
  sessionExpired: boolean
}

function readSessionState(sessionExpired: boolean): SessionState {
  return { isAuthenticated: getToken() !== null, role: getRole(), sessionExpired }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(() => readSessionState(false))

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession()
      setState(readSessionState(true))
    })
    return () => {
      setUnauthorizedHandler(() => undefined)
    }
  }, [])

  function signIn(token: string): void {
    setToken(token)
    setState(readSessionState(false))
  }

  function signOut(): void {
    clearSession()
    setState(readSessionState(false))
  }

  return <SessionContext value={{ ...state, signIn, signOut }}>{children}</SessionContext>
}
