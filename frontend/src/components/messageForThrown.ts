import { ApiRequestError } from '../api/client'
import { messageForError } from '../domain/errors'

// Anything that is not an API failure gets the generic message, never its own text.
export function messageForThrown(error: unknown): string {
  return messageForError(
    error instanceof ApiRequestError ? error.failure : { kind: 'api', code: 'UNKNOWN_ERROR' },
  )
}
