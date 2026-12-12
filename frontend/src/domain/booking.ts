export type BookableEvent = {
  starts_at: string
  seats_available: number
}

export type BookingRejection = 'EVENT_STARTED' | 'SOLD_OUT' | 'INVALID_QUANTITY'

export type BookingCheck = { ok: true } | { ok: false; reason: BookingRejection }

export function canBook(event: BookableEvent, quantity: number, now: Date): BookingCheck {}
