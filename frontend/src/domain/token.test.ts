import { base64UrlEncode, buildToken } from '../test/token'
import { isTokenExpired, roleFromToken } from './token'

const NOW = new Date('2026-06-15T12:00:00Z')
const NOW_SECONDS = NOW.getTime() / 1000
const ONE_HOUR_SECONDS = 3600
const USER_ID = '6f1c2d3e-0000-4000-8000-000000000001'

const MALFORMED_TOKENS = {
  'two segments': 'header.payload',
  'four segments': 'a.b.c.d',
  'empty string': '',
  'payload that is not JSON': `${base64UrlEncode('{"alg":"HS256"}')}.${base64UrlEncode('not json')}.unsigned`,
}

const NON_OBJECT_PAYLOADS = {
  null: 'null',
  'an array': '["admin"]',
  'the string "admin"': '"admin"',
}

function tokenWithRawPayload(json: string): string {
  return `${base64UrlEncode('{"alg":"HS256"}')}.${base64UrlEncode(json)}.unsigned`
}

describe('roleFromToken', () => {
  it('UI-99 returns admin for a token whose role is admin', () => {
    expect(roleFromToken(buildToken({ sub: USER_ID, role: 'admin' }))).toBe('admin')
  })

  it('UI-99 returns user for a token whose role is user', () => {
    expect(roleFromToken(buildToken({ sub: USER_ID, role: 'user' }))).toBe('user')
  })

  it('UI-100 returns null when the role is unknown', () => {
    expect(roleFromToken(buildToken({ sub: USER_ID, role: 'superuser' }))).toBeNull()
  })

  it('UI-100 returns null when there is no role claim', () => {
    expect(roleFromToken(buildToken({ sub: USER_ID }))).toBeNull()
  })

  it.each(Object.entries(MALFORMED_TOKENS))('UI-101 returns null for a malformed token: %s', (_, token) => {
    expect(roleFromToken(token)).toBeNull()
  })

  it.each(Object.entries(NON_OBJECT_PAYLOADS))('UI-101 returns null when the payload is not an object: %s', (_, json) => {
    expect(roleFromToken(tokenWithRawPayload(json))).toBeNull()
  })
})

describe('token payload', () => {
  it('UI-102 decodes base64url characters and missing padding', () => {
    const token = buildToken({ role: 'admin', note: '~~~???' })
    const [, payload = ''] = token.split('.')
    expect(payload).toMatch(/-/)
    expect(payload).toMatch(/_/)
    expect(payload.length % 4).not.toBe(0)

    expect(roleFromToken(token)).toBe('admin')
  })
})

describe('isTokenExpired', () => {
  it('UI-103 is false when exp is in the future', () => {
    const token = buildToken({ role: 'user', exp: NOW_SECONDS + ONE_HOUR_SECONDS })

    expect(isTokenExpired(token, NOW)).toBe(false)
  })

  it('UI-104 is true when exp is exactly now', () => {
    const token = buildToken({ role: 'user', exp: NOW_SECONDS })

    expect(isTokenExpired(token, NOW)).toBe(true)
  })

  it('UI-104 is true when exp is in the past', () => {
    const token = buildToken({ role: 'user', exp: NOW_SECONDS - ONE_HOUR_SECONDS })

    expect(isTokenExpired(token, NOW)).toBe(true)
  })

  it('UI-105 is true when there is no exp claim', () => {
    expect(isTokenExpired(buildToken({ role: 'user' }), NOW)).toBe(true)
  })

  it.each(Object.entries(MALFORMED_TOKENS))('UI-105 is true for a malformed token: %s', (_, token) => {
    expect(isTokenExpired(token, NOW)).toBe(true)
  })

  it.each(Object.entries(NON_OBJECT_PAYLOADS))('UI-105 is true when the payload is not an object: %s', (_, json) => {
    expect(isTokenExpired(tokenWithRawPayload(json), NOW)).toBe(true)
  })

  it.each([
    ['a string', '9999999999'],
    ['null', null],
  ])('UI-105 is true when exp is %s', (_, exp) => {
    expect(isTokenExpired(buildToken({ role: 'user', exp }), NOW)).toBe(true)
  })
})
