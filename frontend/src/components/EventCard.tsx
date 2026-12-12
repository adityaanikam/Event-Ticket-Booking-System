import { formatEventDate } from '../domain/formatEventDate'
import { formatINR, toCents } from '../domain/money'
import { seatsLabel, ticketState, type TicketState } from '../domain/ticketState'

export type EventCardEvent = {
  name: string
  venue: string
  category: string
  starts_at: string
  ticket_price: string
  seats_available: number
}

const STATUS_COLOUR: Record<TicketState, string> = {
  available: 'text-ink',
  low_stock: 'text-vermilion',
  sold_out: 'text-off-text',
  started: 'text-off-text',
}

const NOTCH = 'absolute -left-2 size-4 rounded-full bg-cream'
const BOOK =
  'rounded border border-transparent bg-vermilion px-4 py-1 text-sm font-medium text-paper disabled:border-grey disabled:bg-transparent disabled:text-off-text'

function statusText(state: TicketState, seats: number): string {
  if (state === 'started') {
    return 'Started'
  }
  return state === 'sold_out' ? 'Sold out' : seatsLabel(seats)
}

export function EventCard({ event, now, onBook }: { event: EventCardEvent; now: Date; onBook?: () => void }) {
  const date = formatEventDate(event.starts_at)
  const state = ticketState(event, now)
  const bookable = state === 'available' || state === 'low_stock'

  return (
    <article className="flex overflow-hidden rounded-lg border border-grey bg-paper">
      <time dateTime={event.starts_at} className="flex w-16 shrink-0 flex-col items-center justify-center py-3 font-mono sm:w-24">
        <span className="text-2xl font-medium">{date.day}</span>
        <span className="uppercase">{date.month}</span>
        <span className="text-sm text-muted">{date.year}</span>
        <span className="text-sm">{date.time}</span>
      </time>
      <div className="min-w-0 flex-1 border-l border-grey p-3 wrap-break-word">
        <h2 className="text-lg font-medium">{event.name}</h2>
        <p>{event.venue}</p>
        <p className="text-sm text-muted">{event.category}</p>
      </div>
      <div className="relative flex w-28 shrink-0 flex-col items-center justify-center gap-1 p-2 text-center sm:w-36">
        <div aria-hidden="true" className="absolute inset-y-0 left-0 border-l-2 border-dashed border-grey">
          <span className={`${NOTCH} -top-2`} />
          <span className={`${NOTCH} -bottom-2`} />
        </div>
        <p className="font-mono font-medium wrap-anywhere">{formatINR(toCents(event.ticket_price))}</p>
        {/* A button that cannot be used says why itself, so the reason is not written twice (UI-16). */}
        {bookable && (
          <p className={`text-sm font-medium ${STATUS_COLOUR[state]}`}>{statusText(state, event.seats_available)}</p>
        )}
        <button type="button" className={BOOK} disabled={!bookable} onClick={onBook}>
          {bookable ? 'Book' : statusText(state, event.seats_available)}
        </button>
      </div>
    </article>
  )
}
