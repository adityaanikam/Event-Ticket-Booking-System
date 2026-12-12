import { useEffect, useState } from 'react'
import { ApiRequestError, request } from '../api/client'
import { getToken } from '../auth/session'
import { BookingDialog } from '../components/BookingDialog'
import { EventCard, type EventCardEvent } from '../components/EventCard'
import { EventFilters, type SearchFilters } from '../components/EventFilters'
import { formStyles } from '../components/formStyles'
import { Hero } from '../components/Hero'
import { messageForError, type ApiFailure } from '../domain/errors'

const UNKNOWN_FAILURE: ApiFailure = { kind: 'api', code: 'UNKNOWN_ERROR' }

type FoundEvent = EventCardEvent & { id: string }

// A new object for every submit or retry, so the same filters can be searched again.
type Search = { filters: SearchFilters }

type Outcome = { search: Search } & ({ events: FoundEvent[]; receivedAt: Date } | { failureMessage: string })

const SURFACE = 'rounded-lg border border-grey bg-paper'

function searchPath(filters: SearchFilters): string {
  const query = new URLSearchParams(filters).toString()
  return query === '' ? '/api/events/search' : `/api/events/search?${query}`
}

function useEventSearch() {
  const [search, setSearch] = useState<Search>({ filters: {} })
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  // Bumped to send the same search again while its current results stay on screen (UI-229).
  const [refreshes, setRefreshes] = useState(0)

  useEffect(() => {
    let superseded = false
    const token = getToken()
    const options = { method: 'GET', ...(token !== null && { token }) }
    request<FoundEvent[]>(searchPath(search.filters), options).then(
      (events) => {
        if (!superseded) {
          setOutcome({ search, events, receivedAt: new Date() })
        }
      },
      (error: unknown) => {
        if (!superseded) {
          const failure = error instanceof ApiRequestError ? error.failure : UNKNOWN_FAILURE
          setOutcome({ search, failureMessage: messageForError(failure) })
        }
      },
    )
    return () => {
      superseded = true
    }
  }, [search, refreshes])

  return {
    // null while the latest search has no answer yet.
    outcome: outcome?.search === search ? outcome : null,
    searchFor: (filters: SearchFilters) => {
      setSearch({ filters })
    },
    retry: () => {
      setSearch({ filters: search.filters })
    },
    refresh: () => {
      setRefreshes((count) => count + 1)
    },
  }
}

// One dialog for each event opened so far, all kept mounted, so a booking in flight is not forgotten (UI-227).
function useBookingDialogs() {
  const [opened, setOpened] = useState<FoundEvent[]>([])
  const [openId, setOpenId] = useState<string | null>(null)

  return {
    opened,
    openId,
    open: (event: FoundEvent) => {
      setOpened((events) => [...events.filter(({ id }) => id !== event.id), event])
      setOpenId(event.id)
    },
    close: () => {
      setOpenId(null)
    },
  }
}

type SearchResultsProps = {
  outcome: Outcome | null
  onRetry: () => void
  onBook: (event: FoundEvent) => void
}

function SearchResults({ outcome, onRetry, onBook }: SearchResultsProps) {
  // One element for both, so a screen reader hears its text change to the empty result.
  if (outcome === null || ('events' in outcome && outcome.events.length === 0)) {
    return (
      <p role="status" className={`${SURFACE} p-6 text-center text-muted`}>
        {outcome === null ? 'Loading events…' : 'No upcoming events'}
      </p>
    )
  }
  if ('failureMessage' in outcome) {
    return (
      <div className={`${SURFACE} p-6 text-center`}>
        <p role="alert" className="font-medium text-ink">{outcome.failureMessage}</p>
        <button type="button" className={`mt-3 ${formStyles.button}`} onClick={onRetry}>
          Retry
        </button>
      </div>
    )
  }
  return (
    <ul className="flex flex-col gap-4">
      {outcome.events.map((event) => (
        <li key={event.id}>
          <EventCard
            event={event}
            now={outcome.receivedAt}
            onBook={() => {
              onBook(event)
            }}
          />
        </li>
      ))}
    </ul>
  )
}

export function DashboardPage() {
  const { outcome, searchFor, retry, refresh } = useEventSearch()
  const dialogs = useBookingDialogs()
  const found = outcome !== null && 'events' in outcome ? outcome.events : []

  return (
    <main>
      <Hero />
      <EventFilters onSearch={searchFor} pending={outcome === null} />
      <div className="mx-auto w-full max-w-3xl px-4 py-6">
        <SearchResults outcome={outcome} onRetry={retry} onBook={dialogs.open} />
      </div>
      {dialogs.opened.map((opened) => (
        <BookingDialog
          key={opened.id}
          // The latest seat count; the copy taken on opening if a search no longer lists the event.
          event={found.find(({ id }) => id === opened.id) ?? opened}
          open={dialogs.openId === opened.id}
          onClose={dialogs.close}
          onRefresh={refresh}
        />
      ))}
    </main>
  )
}
