import { useEffect, useRef, useState } from 'react'
import { request } from '../api/client'
import { getToken } from '../auth/session'
import { BookingRow } from '../components/BookingRow'
import type { BookingTicketBooking } from '../components/BookingTicket'
import { formStyles } from '../components/formStyles'
import { messageForThrown } from '../components/messageForThrown'
import { MainContent } from '../components/skipToContent'
import { filterBookings, type BookingFilter } from '../domain/booking'

type MyBooking = BookingTicketBooking & { id: string }

type Outcome = { bookings: MyBooking[]; receivedAt: Date } | { failureMessage: string }

const FILTERS: { filter: BookingFilter; label: string }[] = [
  { filter: 'all', label: 'All' },
  { filter: 'confirmed', label: 'Confirmed' },
  { filter: 'cancelled', label: 'Cancelled' },
  { filter: 'past', label: 'Past' },
]

const MESSAGE = 'rounded-lg border border-grey bg-paper p-6 text-center'
const FILTER_BUTTON =
  'rounded border border-grey bg-paper px-4 py-1 text-sm font-medium aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-cream'

function useMyBookings() {
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  // Bumped to load again while the current list stays on screen.
  const [refreshes, setRefreshes] = useState(0)

  useEffect(() => {
    let superseded = false
    const token = getToken()
    const options = { method: 'GET', ...(token !== null && { token }) }
    request<MyBooking[]>('/api/bookings/me', options).then(
      (bookings) => {
        if (!superseded) {
          setOutcome({ bookings, receivedAt: new Date() })
        }
      },
      (error: unknown) => {
        if (!superseded) {
          setOutcome({ failureMessage: messageForThrown(error) })
        }
      },
    )
    return () => {
      superseded = true
    }
  }, [refreshes])

  return {
    outcome,
    refreshes,
    refresh: () => {
      setRefreshes((count) => count + 1)
    },
  }
}

type BookingListProps = { bookings: MyBooking[]; receivedAt: Date; onRefresh: () => void }

function FilteredBookings({ bookings, receivedAt, onRefresh }: BookingListProps) {
  const [filter, setFilter] = useState<BookingFilter>('all')
  const shown = filterBookings(bookings, filter, receivedAt)

  return (
    <>
      <div role="group" aria-label="Filter bookings" className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((option) => (
          <button
            key={option.filter}
            type="button"
            className={FILTER_BUTTON}
            aria-pressed={option.filter === filter}
            onClick={() => {
              setFilter(option.filter)
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className={`${MESSAGE} text-muted`}>No bookings match this filter</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {shown.map((booking) => (
            <li key={booking.id}>
              <BookingRow booking={booking} now={receivedAt} onRefresh={onRefresh} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function Bookings({ outcome, onRefresh }: { outcome: Outcome | null; onRefresh: () => void }) {
  if (outcome === null) {
    return (
      <p role="status" className={`${MESSAGE} text-muted`}>
        Loading bookings…
      </p>
    )
  }
  if ('failureMessage' in outcome) {
    return (
      <p role="alert" className={`${MESSAGE} font-medium`}>
        {outcome.failureMessage}
      </p>
    )
  }
  if (outcome.bookings.length === 0) {
    return <p className={`${MESSAGE} text-muted`}>You have no bookings</p>
  }
  return <FilteredBookings bookings={outcome.bookings} receivedAt={outcome.receivedAt} onRefresh={onRefresh} />
}

// A booking can leave the filtered list while it has focus, so the page heading takes it (UI-269).
function useFocusWhenLost(outcome: Outcome | null, refreshes: number) {
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (refreshes > 0 && document.activeElement === document.body) {
      headingRef.current?.focus()
    }
  }, [outcome, refreshes])

  return headingRef
}

export function MyBookingsPage() {
  const { outcome, refreshes, refresh } = useMyBookings()
  const headingRef = useFocusWhenLost(outcome, refreshes)

  return (
    <MainContent className="mx-auto w-full max-w-3xl px-4 py-6">
      <h1 ref={headingRef} tabIndex={-1} className={formStyles.pageTitle}>My bookings</h1>
      <Bookings outcome={outcome} onRefresh={refresh} />
    </MainContent>
  )
}
