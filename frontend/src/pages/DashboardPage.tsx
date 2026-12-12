import { useEffect, useState } from 'react'
import { ApiRequestError, request } from '../api/client'
import { getToken } from '../auth/session'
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
  }, [search])

  return {
    // null while the latest search has no answer yet.
    outcome: outcome?.search === search ? outcome : null,
    searchFor: (filters: SearchFilters) => {
      setSearch({ filters })
    },
    retry: () => {
      setSearch({ filters: search.filters })
    },
  }
}

function SearchResults({ outcome, onRetry }: { outcome: Outcome | null; onRetry: () => void }) {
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
          <EventCard event={event} now={outcome.receivedAt} />
        </li>
      ))}
    </ul>
  )
}

export function DashboardPage() {
  const { outcome, searchFor, retry } = useEventSearch()

  return (
    <main>
      <Hero />
      <EventFilters onSearch={searchFor} pending={outcome === null} />
      <div className="mx-auto w-full max-w-3xl px-4 py-6">
        <SearchResults outcome={outcome} onRetry={retry} />
      </div>
    </main>
  )
}
