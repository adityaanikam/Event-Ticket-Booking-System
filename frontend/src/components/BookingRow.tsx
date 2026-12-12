import { useEffect, useRef, useState } from 'react'
import { request } from '../api/client'
import { getToken } from '../auth/session'
import { canCancel } from '../domain/booking'
import { BookingTicket, type BookingTicketBooking } from './BookingTicket'
import { Dialog } from './Dialog'
import { formStyles } from './formStyles'
import { messageForThrown } from './messageForThrown'
import { ticketCount } from './ticketCount'

const OUTLINED = 'rounded border border-ink bg-paper px-4 py-2 font-medium disabled:border-grey disabled:text-off-text'

type BookingRowProps = {
  booking: BookingTicketBooking & { id: string }
  now: Date
  // Called after every cancel the server answers, so the page can reload the bookings (D-45).
  onRefresh: () => void
}

function useCancel(bookingId: string, onRefresh: () => void) {
  const [pending, setPending] = useState(false)
  const [failureMessage, setFailureMessage] = useState<string | null>(null)

  async function send() {
    const token = getToken()
    const options = { method: 'POST', ...(token !== null && { token }) }
    try {
      await request(`/api/bookings/${bookingId}/cancel`, options)
    } catch (error) {
      setFailureMessage(messageForThrown(error))
      // Only a failure can be tried again; after a success the reloaded booking takes over.
      setPending(false)
    }
    onRefresh()
  }

  function cancel() {
    setFailureMessage(null)
    setPending(true)
    void send()
  }

  return { pending, failureMessage, cancel }
}

export function BookingRow({ booking, now, onRefresh }: BookingRowProps) {
  const [confirming, setConfirming] = useState(false)
  const { pending, failureMessage, cancel } = useCancel(booking.id, onRefresh)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const close = () => {
    setConfirming(false)
  }

  // The dialog cannot give focus back to a disabled "Cancel" button, so the heading takes it (UI-266).
  useEffect(() => {
    if (pending) {
      headingRef.current?.focus()
    }
  }, [pending])

  return (
    <div className="flex flex-col gap-2">
      <BookingTicket booking={booking} headingRef={headingRef} />
      {failureMessage !== null && <p role="alert" className={formStyles.notice}>{failureMessage}</p>}
      {canCancel(booking, now) && (
        <button
          type="button"
          className={`self-end ${OUTLINED}`}
          disabled={pending}
          onClick={() => {
            setConfirming(true)
          }}
        >
          Cancel
        </button>
      )}
      <Dialog open={confirming} title="Cancel booking?" onClose={close}>
        <p className="rounded-lg border border-grey bg-paper p-4 wrap-break-word">
          {booking.event.name}: <span className="font-mono">{ticketCount(booking.tickets)}</span>
        </p>
        <button
          type="button"
          className={formStyles.button}
          onClick={() => {
            close()
            cancel()
          }}
        >
          Yes, cancel
        </button>
        <button type="button" className={OUTLINED} onClick={close}>
          Keep booking
        </button>
      </Dialog>
    </div>
  )
}
