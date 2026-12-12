import { validateLogin, validateRegistration } from './credentials'

const VALID_EMAIL = 'ada@example.com'
const VALID_PASSWORD = 'correct horse'

const ENTER_EMAIL = 'Enter your email.'
const INVALID_EMAIL = 'Enter a valid email address.'
const ENTER_PASSWORD = 'Enter your password.'
const TOO_SHORT = 'Use at least 8 characters.'
const TOO_LONG = 'That password is too long (72 bytes at most).'

const THREE_BYTE_CHARACTER = '€'

describe('validateRegistration', () => {
  it('UI-106 accepts a well-formed email and a valid password', () => {
    expect(validateRegistration(VALID_EMAIL, VALID_PASSWORD)).toEqual({ ok: true })
  })

  it('UI-106 accepts a password of exactly 8 characters', () => {
    expect(validateRegistration(VALID_EMAIL, 'abcdefgh')).toEqual({ ok: true })
  })

  it('UI-106 accepts a password of exactly 72 ASCII bytes', () => {
    expect(validateRegistration(VALID_EMAIL, 'a'.repeat(72))).toEqual({ ok: true })
  })

  it('UI-106 accepts an email with surrounding whitespace, which the backend trims', () => {
    expect(validateRegistration('  ada@example.com  ', VALID_PASSWORD)).toEqual({ ok: true })
  })

  it('UI-107 rejects an empty email', () => {
    expect(validateRegistration('', VALID_PASSWORD)).toEqual({
      ok: false,
      errors: { email: ENTER_EMAIL },
    })
  })

  it('UI-107 rejects an email that is only whitespace', () => {
    expect(validateRegistration('   ', VALID_PASSWORD)).toEqual({
      ok: false,
      errors: { email: ENTER_EMAIL },
    })
  })

  it.each([
    ['no @', 'ada.example.com'],
    ['two @', 'ada@lovelace@example.com'],
    ['nothing before @', '@example.com'],
    ['no dot in the domain', 'ada@localhost'],
    ['nothing before the dot', 'ada@.com'],
    ['nothing after the dot', 'ada@example.'],
  ])('UI-108 rejects an email with %s', (_case, email) => {
    expect(validateRegistration(email, VALID_PASSWORD)).toEqual({
      ok: false,
      errors: { email: INVALID_EMAIL },
    })
  })

  it('UI-109 rejects an empty password', () => {
    expect(validateRegistration(VALID_EMAIL, '')).toEqual({
      ok: false,
      errors: { password: ENTER_PASSWORD },
    })
  })

  it('UI-110 rejects a password of 7 characters', () => {
    expect(validateRegistration(VALID_EMAIL, 'abcdefg')).toEqual({
      ok: false,
      errors: { password: TOO_SHORT },
    })
  })

  it('UI-110 counts code points, so 4 emoji are 4 characters, not 8', () => {
    expect(validateRegistration(VALID_EMAIL, '😀😀😀😀')).toEqual({
      ok: false,
      errors: { password: TOO_SHORT },
    })
  })

  it('UI-111 rejects a password of 73 ASCII bytes', () => {
    expect(validateRegistration(VALID_EMAIL, 'a'.repeat(73))).toEqual({
      ok: false,
      errors: { password: TOO_LONG },
    })
  })

  it('UI-111 rejects a multi-byte password under 72 characters but over 72 bytes', () => {
    const password = THREE_BYTE_CHARACTER.repeat(25) // 25 characters, 75 bytes

    expect(validateRegistration(VALID_EMAIL, password)).toEqual({
      ok: false,
      errors: { password: TOO_LONG },
    })
  })

  it('UI-107 UI-109 reports both errors when both fields are empty', () => {
    expect(validateRegistration('', '')).toEqual({
      ok: false,
      errors: { email: ENTER_EMAIL, password: ENTER_PASSWORD },
    })
  })
})

describe('validateLogin', () => {
  it('UI-112 rejects an empty email', () => {
    expect(validateLogin('', VALID_PASSWORD)).toEqual({
      ok: false,
      errors: { email: ENTER_EMAIL },
    })
  })

  it('UI-112 rejects an email that is only whitespace', () => {
    expect(validateLogin('   ', VALID_PASSWORD)).toEqual({
      ok: false,
      errors: { email: ENTER_EMAIL },
    })
  })

  it('UI-112 rejects an empty password', () => {
    expect(validateLogin(VALID_EMAIL, '')).toEqual({
      ok: false,
      errors: { password: ENTER_PASSWORD },
    })
  })

  it('UI-112 reports both errors when both fields are empty', () => {
    expect(validateLogin('', '')).toEqual({
      ok: false,
      errors: { email: ENTER_EMAIL, password: ENTER_PASSWORD },
    })
  })

  it.each([
    ['a one-character password', VALID_EMAIL, 'x'],
    ['a password over 72 bytes', VALID_EMAIL, THREE_BYTE_CHARACTER.repeat(25)],
    ['an email that is not well-formed', 'not-an-email', VALID_PASSWORD],
  ])('UI-113 accepts %s', (_case, email, password) => {
    expect(validateLogin(email, password)).toEqual({ ok: true })
  })
})
