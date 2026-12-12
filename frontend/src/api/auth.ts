import { request } from './client'

export type TokenResponse = {
  access_token: string
  token_type: 'bearer'
}

export type RegisteredUser = {
  id: string
  email: string
  is_admin: boolean
}

export function register(email: string, password: string): Promise<RegisteredUser> {
  return request<RegisteredUser>('/api/auth/register', { method: 'POST', body: { email, password } })
}

export function login(email: string, password: string): Promise<TokenResponse> {
  return request<TokenResponse>('/api/auth/login', { method: 'POST', body: { email, password } })
}
