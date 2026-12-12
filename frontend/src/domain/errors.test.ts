import { messageForError, type ApiFailure } from './errors'

function apiFailure(code: string, message?: string): ApiFailure {
  return message === undefined ? { kind: 'api', code } : { kind: 'api', code, message }
}

describe('messageForError', () => {
  it('UI-84 insufficient seats shows its own message, not the server text', () => {
    expect(messageForError(apiFailure('INSUFFICIENT_SEATS', 'Only 2 seats available.'))).toBe(
      'Not enough seats are left. Reduce the number of tickets and try again.',
    )
  })

  it('UI-85 event already started shows its own message, not the server text', () => {
    expect(messageForError(apiFailure('EVENT_ALREADY_STARTED', 'Event started at 18:00 UTC.'))).toBe(
      'This event has already started.',
    )
  })

  it('UI-86 any other code shows the server message unchanged', () => {
    expect(messageForError(apiFailure('EMAIL_TAKEN', 'An account with this email already exists.'))).toBe(
      'An account with this email already exists.',
    )
  })

  it('UI-86 a code named like a built-in object property shows the server message', () => {
    expect(messageForError(apiFailure('constructor', 'Custom text'))).toBe('Custom text')
  })

  it('UI-87 an unknown code with no message falls back to the generic text', () => {
    expect(messageForError(apiFailure('SOMETHING_NEW'))).toBe('Something went wrong. Please try again.')
  })

  it('UI-87 an empty server message counts as missing and falls back to the generic text', () => {
    expect(messageForError(apiFailure('EMAIL_TAKEN', ''))).toBe('Something went wrong. Please try again.')
  })

  it('UI-88 a network failure says the server cannot be reached', () => {
    expect(messageForError({ kind: 'network' })).toBe(
      "Can't reach the server. Check your connection and try again.",
    )
  })

  it('UI-89 internal error shows the fixed UI message and never the server text', () => {
    expect(messageForError(apiFailure('INTERNAL_ERROR', 'Internal server error'))).toBe(
      'Something went wrong on our side. Please try again in a moment.',
    )
  })
})
