export type BookableEvent = {
  starts_at: string
  seats_available: number
}

export type BookingRejection = 'EVENT_STARTED' | 'SOLD_OUT' | 'INVALID_QUANTITY'

export type BookingCheck = { ok: true } | { ok: false; reason: BookingRejection }

export function canBook(event: BookableEvent, quantity: number, now: Date): BookingCheck {
  if (now.getTime() >= new Date(event.starts_at).getTime()) {
    return { ok: false, reason: 'EVENT_STARTED' }
  }
  if (event.seats_available === 0) {
    return { ok: false, reason: 'SOLD_OUT' }
  }
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > event.seats_available) {
    return { ok: false, reason: 'INVALID_QUANTITY' }
  }
  return { ok: true }
}

export type BookingStatus = 'confirmed' | 'cancelled'

export type CancellableBooking = {
  status: BookingStatus
  event: { starts_at: string }
}

export function canCancel(booking: CancellableBooking, now: Date): boolean {
  return booking.status === 'confirmed' && now.getTime() < new Date(booking.event.starts_at).getTime()
}
