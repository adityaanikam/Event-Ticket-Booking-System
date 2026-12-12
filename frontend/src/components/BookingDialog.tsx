import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import { ApiRequestError, request } from '../api/client'
import { getToken } from '../auth/session'
import { messageForError, type ApiFailure } from '../domain/errors'
import { formatEventDate } from '../domain/formatEventDate'
import { formatINR, toCents, totalCents } from '../domain/money'
import { Dialog } from './Dialog'
import { formStyles } from './formStyles'

type BookableTickets = {
  id: string
  name: string
  venue: string
  starts_at: string
  ticket_price: string
  seats_available: number
}

type BookingDialogProps = {
  event: BookableTickets
  open: boolean
  onClose: () => void
  // Called after every booking attempt the server answers, so the page can reload seats (D-45).
  onRefresh: () => void
}

// The parts of the server's answer that the receipt shows.
type Booked = { id: string; tickets: number; total_price: string }

const UNKNOWN_FAILURE: ApiFailure = { kind: 'api', code: 'UNKNOWN_ERROR' }
const CARD = 'rounded-lg border border-grey bg-paper'
// Cream, to read as holes punched through the paper to the drawer behind.
const NOTCH = 'absolute -top-2 size-4 rounded-full border border-grey bg-cream'
const CONFIRM = 'rounded bg-vermilion px-4 py-2 font-medium text-paper disabled:opacity-60'

// The typed text as a ticket count, or null when it is not a whole number from 1 to `seats`.
function parseQuantity(text: string, seats: number): number | null {
  const tickets = Number(text)
  return /^\d+$/.test(text) && tickets >= 1 && tickets <= seats ? tickets : null
}

type Pending = { pending: boolean; setPending: (pending: boolean) => void }

function useBooking(eventId: string, onRefresh: () => void, { pending, setPending }: Pending) {
  const [booked, setBooked] = useState<Booked | null>(null)
  const [failureMessage, setFailureMessage] = useState<string | null>(null)

  async function send(tickets: number) {
    const token = getToken()
    const options = { method: 'POST', body: { tickets }, ...(token !== null && { token }) }
    try {
      setBooked(await request<Booked>(`/api/events/${eventId}/book`, options))
    } catch (error) {
      setFailureMessage(messageForError(error instanceof ApiRequestError ? error.failure : UNKNOWN_FAILURE))
    }
    setPending(false)
    onRefresh()
  }

  function book(tickets: number) {
    // Enter in the field can submit without clicking the disabled button.
    if (pending) {
      return
    }
    setFailureMessage(null)
    setPending(true)
    void send(tickets)
  }

  return { booked, failureMessage, book }
}

function Receipt({ event, booked }: { event: BookableTickets; booked: Booked }) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const date = formatEventDate(event.starts_at)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  return (
    <article className={`${CARD} overflow-hidden wrap-break-word`}>
      <div className="flex flex-col gap-1 p-4">
        {/* In the tab order, so the dialog's focus trap counts it (UI-75). */}
        <h3 ref={headingRef} tabIndex={0} className="text-lg font-medium">
          Booking confirmed
        </h3>
        <p className="font-medium">{event.name}</p>
        <p>{event.venue}</p>
        <time dateTime={event.starts_at} className="font-mono text-sm text-muted">
          {date.day} {date.month} {date.year}, {date.time}
        </time>
      </div>
      <div className="relative border-t-2 border-dashed border-grey p-4">
        <span aria-hidden="true" className={`${NOTCH} -left-2`} />
        <span aria-hidden="true" className={`${NOTCH} -right-2`} />
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          <dt>Tickets</dt>
          <dd className="text-right font-mono">{booked.tickets}</dd>
          <dt>Total</dt>
          <dd className="text-right font-mono font-medium">{formatINR(toCents(booked.total_price))}</dd>
          <dt>Reference</dt>
          <dd className="text-right font-mono text-sm wrap-anywhere">{booked.id}</dd>
        </dl>
      </div>
    </article>
  )
}

// Mounted only while the dialog is open, so every opening starts again at one ticket.
function BookingForm({ event, onRefresh, ...inFlight }: { event: BookableTickets; onRefresh: () => void } & Pending) {
  const { pending } = inFlight
  const { booked, failureMessage, book } = useBooking(event.id, onRefresh, inFlight)
  const [text, setText] = useState('1')
  const fieldId = useId()
  const errorId = useId()
  const totalId = useId()
  const tickets = parseQuantity(text, event.seats_available)
  const invalid = tickets === null

  function handleSubmit(submit: SubmitEvent<HTMLFormElement>) {
    submit.preventDefault()
    if (tickets !== null) {
      book(tickets)
    }
  }

  if (booked !== null) {
    return <Receipt event={event} booked={booked} />
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={`${CARD} p-4 ${formStyles.form}`}>
      {failureMessage !== null && <p role="alert" className={formStyles.notice}>{failureMessage}</p>}
      <p className="font-medium wrap-break-word">{event.name}</p>
      <div className={formStyles.field}>
        <label htmlFor={fieldId}>Tickets</label>
        <div className="flex gap-2">
          <button
            type="button"
            aria-label="Remove a ticket"
            className={formStyles.button}
            disabled={invalid || tickets <= 1}
            onClick={() => {
              setText(String(Number(text) - 1))
            }}
          >
            −
          </button>
          <input
            id={fieldId}
            type="text"
            inputMode="numeric"
            className={`min-w-0 text-center font-mono ${formStyles.input}`}
            value={text}
            aria-invalid={invalid}
            aria-describedby={invalid ? errorId : undefined}
            onChange={(change) => {
              setText(change.target.value)
            }}
          />
          <button
            type="button"
            aria-label="Add a ticket"
            className={formStyles.button}
            disabled={invalid || tickets >= event.seats_available}
            onClick={() => {
              setText(String(Number(text) + 1))
            }}
          >
            +
          </button>
        </div>
        {invalid && (
          <p id={errorId} className={formStyles.error}>
            Enter a whole number from 1 to {event.seats_available}.
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 border-t-2 border-dashed border-grey pt-4">
        <label htmlFor={totalId}>Total</label>
        <output id={totalId} className="font-mono font-medium wrap-anywhere">
          {invalid ? '' : formatINR(totalCents(toCents(event.ticket_price), tickets))}
        </output>
      </div>
      <button type="submit" className={CONFIRM} disabled={invalid || pending}>
        Confirm
      </button>
    </form>
  )
}

export function BookingDialog({ event, open, onClose, onRefresh }: BookingDialogProps) {
  // Kept here, not in the form: closing the dialog must not forget a booking in flight (UI-227).
  const [pending, setPending] = useState(false)

  return (
    <Dialog open={open} title="Book tickets" onClose={onClose}>
      <BookingForm event={event} onRefresh={onRefresh} pending={pending} setPending={setPending} />
    </Dialog>
  )
}
