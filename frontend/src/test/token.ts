/** Unpadded base64url, as JWTs use. ASCII text only (btoa). */
export function base64UrlEncode(text: string): string {
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Builds an unsigned JWT-shaped token; the browser never checks the signature (D-56). */
export function buildToken(payload: Record<string, unknown>): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  return `${header}.${base64UrlEncode(JSON.stringify(payload))}.unsigned`
}
