import { hasStarted } from './started'

export const LOW_STOCK_THRESHOLD = 10

export type TicketState = 'started' | 'sold_out' | 'low_stock' | 'available'

export type TicketStateEvent = {
  starts_at: string
  seats_available: number
}

export function ticketState(event: TicketStateEvent, now: Date): TicketState {
  if (hasStarted(event.starts_at, now)) {
    return 'started'
  }
  if (event.seats_available === 0) {
    return 'sold_out'
  }
  if (event.seats_available < LOW_STOCK_THRESHOLD) {
    return 'low_stock'
  }
  return 'available'
}

export function seatsLabel(seats: number): string {
  if (seats > 0 && seats < LOW_STOCK_THRESHOLD) {
    return `Only ${String(seats)} left`
  }
  return `${String(seats)} seats left`
}
