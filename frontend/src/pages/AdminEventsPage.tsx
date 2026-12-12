import { useEffect, useRef, useState } from 'react'
import { request } from '../api/client'
import { getToken } from '../auth/session'
import { AddSeatsDialog } from '../components/AddSeatsDialog'
import { AdminEventTable, type AdminEvent } from '../components/AdminEventTable'
import { DeleteEventDialog } from '../components/DeleteEventDialog'
import { Dialog } from '../components/Dialog'
import { EventForm } from '../components/EventForm'
import { formStyles } from '../components/formStyles'
import { messageForThrown } from '../components/messageForThrown'
import { MainContent } from '../components/skipToContent'

type Outcome = { events: AdminEvent[] } | { failureMessage: string }

const SURFACE = 'rounded-lg border border-grey bg-paper'

function useAdminEvents() {
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let superseded = false
    const token = getToken()
    const options = { method: 'GET', ...(token !== null && { token }) }
    request<AdminEvent[]>('/api/events', options).then(
      (events) => {
        if (!superseded) {
          setOutcome({ events })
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
  }, [attempt])

  return {
    outcome,
    // Shows a change the server has already confirmed, without waiting for the reload.
    change: (update: (events: AdminEvent[]) => AdminEvent[]) => {
      setOutcome((current) =>
        current !== null && 'events' in current ? { events: update(current.events) } : current,
      )
    },
    // Loads again while the current list stays on screen.
    refresh: () => {
      setAttempt((count) => count + 1)
    },
    retry: () => {
      setOutcome(null)
      setAttempt((count) => count + 1)
    },
  }
}

type AdminEventsProps = {
  outcome: Outcome | null
  onRetry: () => void
  onEdit: (event: AdminEvent) => void
  onAddSeats: (event: AdminEvent) => void
  onDelete: (event: AdminEvent) => void
}

function AdminEvents({ outcome, onRetry, ...actions }: AdminEventsProps) {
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
        <p role="alert" className="font-medium">{outcome.failureMessage}</p>
        <button type="button" className={`mt-3 ${formStyles.button}`} onClick={onRetry}>
          Retry
        </button>
      </div>
    )
  }
  return <AdminEventTable events={outcome.events} {...actions} />
}

// Which form is open: a new event, or the listed event being edited.
type Editor = { event?: AdminEvent }

type RowAction = { kind: 'add-seats' | 'delete'; event: AdminEvent }

function actionKey({ kind, event }: RowAction): string {
  return `${kind}:${event.id}`
}

// One dialog for each row action opened so far, all kept mounted, so a request in flight is not forgotten (UI-259).
function useRowActions() {
  const [opened, setOpened] = useState<RowAction[]>([])
  const [openKey, setOpenKey] = useState<string | null>(null)

  return {
    opened,
    openKey,
    open: (action: RowAction) => {
      const key = actionKey(action)
      setOpened((actions) => [...actions.filter((other) => actionKey(other) !== key), action])
      setOpenKey(key)
    },
    // Only the named dialog: a late answer must not close one opened since (UI-257).
    close: (key: string) => {
      setOpenKey((current) => (current === key ? null : current))
    },
  }
}

// A deleted row takes the button that opened its dialog with it, so focus needs somewhere else to go (UI-265).
function useFocusAfterDelete() {
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [deletions, setDeletions] = useState(0)

  // An effect, so it runs once the dialog has closed and the page is no longer inert.
  useEffect(() => {
    // Only focus that was lost: a late answer must not pull it away from something else.
    if (deletions > 0 && document.activeElement === document.body) {
      headingRef.current?.focus()
    }
  }, [deletions])

  return {
    headingRef,
    deleted: () => {
      setDeletions((count) => count + 1)
    },
  }
}

export function AdminEventsPage() {
  const { outcome, change, retry, refresh } = useAdminEvents()
  const rowActions = useRowActions()
  const { headingRef, deleted } = useFocusAfterDelete()
  const [editor, setEditor] = useState<Editor | null>(null)

  function close() {
    setEditor(null)
  }

  return (
    <MainContent className="mx-auto w-full max-w-5xl px-4 py-6">
      <h1 ref={headingRef} tabIndex={-1} className={formStyles.pageTitle}>
        Manage events
      </h1>
      <button
        type="button"
        className={`mb-4 ${formStyles.button}`}
        onClick={() => {
          setEditor({})
        }}
      >
        Create event
      </button>
      <AdminEvents
        outcome={outcome}
        onRetry={retry}
        onEdit={(event) => {
          setEditor({ event })
        }}
        onAddSeats={(event) => {
          rowActions.open({ kind: 'add-seats', event })
        }}
        onDelete={(event) => {
          rowActions.open({ kind: 'delete', event })
        }}
      />
      {rowActions.opened.map((action) => {
        const key = actionKey(action)
        const shared = {
          event: action.event,
          open: rowActions.openKey === key,
          onClose: () => {
            rowActions.close(key)
          },
          onFailed: refresh,
        }
        return action.kind === 'add-seats' ? (
          <AddSeatsDialog
            key={key}
            {...shared}
            onAdded={(updated) => {
              change((events) => events.map((event) => (event.id === updated.id ? updated : event)))
              rowActions.close(key)
              refresh()
            }}
          />
        ) : (
          <DeleteEventDialog
            key={key}
            {...shared}
            onDeleted={() => {
              change((events) => events.filter((event) => event.id !== action.event.id))
              rowActions.close(key)
              deleted()
              refresh()
            }}
          />
        )
      })}
      <Dialog
        open={editor !== null}
        title={editor?.event === undefined ? 'Create event' : 'Edit event'}
        onClose={close}
      >
        <EventForm
          event={editor?.event}
          onSaved={() => {
            // A save that finishes late must not close a form opened since.
            setEditor((current) => (current === editor ? null : current))
            refresh()
          }}
        />
      </Dialog>
    </MainContent>
  )
}
