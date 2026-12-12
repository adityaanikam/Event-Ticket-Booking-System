export type TicketState = 'started' | 'sold_out' | 'low_stock' | 'available'

export type TicketStateEvent = {
  starts_at: string
  seats_available: number
}

export const ticketState: (event: TicketStateEvent, now: Date) => TicketState = () =>
  undefined as unknown as TicketState

export const seatsLabel: (seats: number) => string = () => undefined as unknown as string
