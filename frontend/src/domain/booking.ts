import { hasStarted } from './started'

export type BookableEvent = {
  starts_at: string
  seats_available: number
}

export type BookingRejection = 'EVENT_STARTED' | 'SOLD_OUT' | 'INVALID_QUANTITY'

export type BookingCheck = { ok: true } | { ok: false; reason: BookingRejection }

export function canBook(event: BookableEvent, quantity: number, now: Date): BookingCheck {
  if (hasStarted(event.starts_at, now)) {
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
  return booking.status === 'confirmed' && !hasStarted(booking.event.starts_at, now)
}

export type BookingFilter = 'all' | 'confirmed' | 'cancelled' | 'past'

export function filterBookings<T extends CancellableBooking>(bookings: T[], filter: BookingFilter, now: Date): T[] {
  const matches: Record<BookingFilter, (booking: T) => boolean> = {
    all: () => true,
    confirmed: (booking) => booking.status === 'confirmed' && !hasStarted(booking.event.starts_at, now),
    cancelled: (booking) => booking.status === 'cancelled',
    past: (booking) => hasStarted(booking.event.starts_at, now),
  }
  return bookings.filter(matches[filter])
}
