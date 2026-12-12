/** What the admin typed, before anything is trimmed or converted. */
export type EventFields = {
  event_code: string
  name: string
  venue: string
  category: string
  starts_at: string
  ticket_price: string
  /** Only a new event has seats to set; editing cannot change them (D-23). */
  seats_available?: string
}

export type EventFieldErrors = Partial<Record<keyof EventFields, string>>

const TEXT_LIMITS = [
  ['event_code', 20],
  ['name', 200],
  ['venue', 200],
  ['category', 50],
] as const

// Up to 8 digits before the dot is exactly what fits NUMERIC(10,2), so no number is parsed (D-38).
const PRICE_PATTERN = /^0*\d{1,8}(\.\d{1,2})?$/
const SEATS_PATTERN = /^\d+$/
const MAX_SEATS = 100_000

export function eventFieldErrors(fields: EventFields): EventFieldErrors {
  const errors: EventFieldErrors = {}
  for (const [field, limit] of TEXT_LIMITS) {
    // Array.from counts code points, as the server does; .length would count an emoji twice.
    const length = Array.from(fields[field].trim()).length
    if (length === 0) {
      errors[field] = 'This field is required.'
    } else if (length > limit) {
      errors[field] = `Use at most ${String(limit)} characters.`
    }
  }
  if (fields.starts_at === '') {
    errors.starts_at = 'Enter the start date and time.'
  }
  if (!PRICE_PATTERN.test(fields.ticket_price.trim())) {
    errors.ticket_price = 'Enter a price from 0 to 99999999.99 with at most two decimals.'
  }
  const seats = fields.seats_available?.trim()
  if (seats !== undefined && !(SEATS_PATTERN.test(seats) && Number(seats) <= MAX_SEATS)) {
    errors.seats_available = `Enter a whole number from 0 to ${String(MAX_SEATS)}.`
  }
  return errors
}

/** The request body for fields that passed `eventFieldErrors`. */
export function toEventBody(fields: EventFields) {
  const [rupees = '', paise = ''] = fields.ticket_price.trim().split('.')
  const { seats_available } = fields
  return {
    event_code: fields.event_code.trim(),
    name: fields.name.trim(),
    venue: fields.venue.trim(),
    category: fields.category.trim(),
    starts_at: toUtcStartsAt(fields.starts_at),
    ticket_price: `${rupees}.${paise.padEnd(2, '0')}`,
    ...(seats_available !== undefined && { seats_available: Number(seats_available.trim()) }),
  }
}

/** A date-time input holds local time with no offset, which `Date` reads as local (D-59). */
export function toUtcStartsAt(localInput: string): string {
  return new Date(localInput).toISOString()
}

export function toLocalStartsAt(startsAt: string): string {
  const date = new Date(startsAt)
  const pad = (value: number) => String(value).padStart(2, '0')
  const day = `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

const MAX_SEATS_TO_ADD = 10_000

export function seatsToAddError(text: string): string | undefined {
  const seats = Number(text.trim())
  const valid = SEATS_PATTERN.test(text.trim()) && seats >= 1 && seats <= MAX_SEATS_TO_ADD
  return valid ? undefined : `Enter a whole number from 1 to ${String(MAX_SEATS_TO_ADD)}.`
}
