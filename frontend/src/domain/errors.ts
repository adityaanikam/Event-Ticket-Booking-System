export type ApiFailure = { kind: 'api'; code: string; message?: string } | { kind: 'network' }

const NETWORK_FAILURE_MESSAGE = "Can't reach the server. Check your connection and try again."
const GENERIC_MESSAGE = 'Something went wrong. Please try again.'

const MESSAGES_BY_CODE = new Map<string, string>([
  ['INSUFFICIENT_SEATS', 'Not enough seats are left. Reduce the number of tickets and try again.'],
  ['EVENT_ALREADY_STARTED', 'This event has already started.'],
  ['INTERNAL_ERROR', 'Something went wrong on our side. Please try again in a moment.'],
])

export function messageForError(failure: ApiFailure): string {
  if (failure.kind === 'network') {
    return NETWORK_FAILURE_MESSAGE
  }
  return MESSAGES_BY_CODE.get(failure.code) ?? (failure.message || GENERIC_MESSAGE)
}
