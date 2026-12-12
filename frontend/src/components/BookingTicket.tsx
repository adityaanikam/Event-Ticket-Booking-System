import type { Ref } from 'react'
import type { BookingStatus } from '../domain/booking'
import { formatEventDate } from '../domain/formatEventDate'
import { formatINR, toCents } from '../domain/money'
import { ticketCount } from './ticketCount'

export type BookingTicketBooking = {
  tickets: number
  total_price: string
  booked_at: string
  status: BookingStatus
  event: { name: string; venue: string; starts_at: string }
}

const STATUS_TEXT: Record<BookingStatus, string> = {
  confirmed: 'Confirmed',
  cancelled: 'Cancelled',
}

function LocalTime({ instant }: { instant: string }) {
  const { day, month, year, time } = formatEventDate(instant)
  return <time dateTime={instant}>{`${day} ${month} ${year}, ${time}`}</time>
}

type BookingTicketProps = { booking: BookingTicketBooking; headingRef?: Ref<HTMLHeadingElement> }

export function BookingTicket({ booking, headingRef }: BookingTicketProps) {
  return (
    <article className="rounded-lg border border-grey bg-paper p-4 wrap-break-word">
      <div className="flex items-start justify-between gap-3">
        <h2 ref={headingRef} tabIndex={-1} className="min-w-0 text-lg font-medium">{booking.event.name}</h2>
        {booking.status === 'cancelled' && (
          <p className="shrink-0 rounded border-2 border-vermilion px-2 font-mono font-medium text-vermilion">VOID</p>
        )}
      </div>
      <p>{booking.event.venue}</p>
      <p className="font-mono">
        <LocalTime instant={booking.event.starts_at} />
      </p>
      <p className="mt-2 flex flex-wrap justify-between gap-2">
        <span>{ticketCount(booking.tickets)}</span>
        <span className="font-mono font-medium">{formatINR(toCents(booking.total_price))}</span>
      </p>
      <p className="mt-2 flex flex-wrap justify-between gap-2 text-sm">
        <span className="text-muted">
          Booked <LocalTime instant={booking.booked_at} />
        </span>
        <span className="font-medium">{STATUS_TEXT[booking.status]}</span>
      </p>
    </article>
  )
}
