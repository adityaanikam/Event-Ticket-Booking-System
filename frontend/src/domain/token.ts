// UX only: the browser never verifies the signature; the server enforces every rule (D-56).

export const ROLES = ['admin', 'user'] as const

export type Role = (typeof ROLES)[number]

type Claims = Record<string, unknown>

export function roleFromToken(token: string): Role | null {
  const role = decodeClaims(token)?.role
  return ROLES.find((known) => known === role) ?? null
}

export function isTokenExpired(token: string, now: Date): boolean {
  const exp = decodeClaims(token)?.exp
  if (typeof exp !== 'number') return true
  return exp * 1000 <= now.getTime()
}

function decodeClaims(token: string): Claims | null {
  const segments = token.split('.')
  if (segments.length !== 3) return null
  try {
    const claims: unknown = JSON.parse(atob(base64UrlToBase64(segments[1] ?? '')))
    return isObject(claims) ? claims : null
  } catch {
    return null
  }
}

function base64UrlToBase64(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/')
  return base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
}

function isObject(value: unknown): value is Claims {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
