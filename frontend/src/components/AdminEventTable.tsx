import { formatEventDate } from '../domain/formatEventDate'
import { formatINR, toCents } from '../domain/money'
import type { EditableEvent } from './EventForm'
import { formStyles } from './formStyles'

export type AdminEvent = EditableEvent & { seats_available: number }

const COLUMNS = ['Code', 'Name', 'Venue', 'Category', 'Starts', 'Price', 'Seats']
const CELL = 'px-3 py-2 text-left'
const FIGURE = `${CELL} font-mono`

type RowActions = {
  onEdit: (event: AdminEvent) => void
  onAddSeats: (event: AdminEvent) => void
  onDelete: (event: AdminEvent) => void
}

function EventRow({ event, onEdit, onAddSeats, onDelete }: { event: AdminEvent } & RowActions) {
  const { day, month, year, time } = formatEventDate(event.starts_at)

  return (
    <tr className="border-t border-grey">
      <td className={`${FIGURE} whitespace-nowrap`}>{event.event_code}</td>
      <td className={CELL}>{event.name}</td>
      <td className={CELL}>{event.venue}</td>
      <td className={CELL}>{event.category}</td>
      <td className={`${FIGURE} whitespace-nowrap`}>
        <time dateTime={event.starts_at}>{`${day} ${month} ${year}, ${time}`}</time>
      </td>
      <td className={FIGURE}>{formatINR(toCents(event.ticket_price))}</td>
      <td className={FIGURE}>{event.seats_available}</td>
      <td className={CELL}>
        <div className="flex gap-2">
          {[
            { text: 'Edit', label: `Edit ${event.name}`, run: onEdit },
            { text: 'Add seats', label: `Add seats to ${event.name}`, run: onAddSeats },
            { text: 'Delete', label: `Delete ${event.name}`, run: onDelete },
          ].map(({ text, label, run }) => (
            <button
              key={text}
              type="button"
              aria-label={label}
              className={`whitespace-nowrap ${formStyles.secondaryButton}`}
              onClick={() => {
                run(event)
              }}
            >
              {text}
            </button>
          ))}
        </div>
      </td>
    </tr>
  )
}

export function AdminEventTable({ events, ...actions }: { events: AdminEvent[] } & RowActions) {
  return (
    // The table scrolls inside its own box, so the page never overflows at 375px (D-47).
    <div className="overflow-x-auto rounded-lg border border-grey bg-paper">
      <table className="w-full text-sm">
        <caption className="sr-only">Events</caption>
        <thead>
          <tr>
            {COLUMNS.map((column) => (
              <th key={column} scope="col" className={`${CELL} font-medium text-muted`}>{column}</th>
            ))}
            {/* Above the row buttons; an empty cell, because it heads no data of its own. */}
            <td />
          </tr>
        </thead>
        <tbody>
          {events.map((event) => (
            <EventRow key={event.id} event={event} {...actions} />
          ))}
        </tbody>
      </table>
    </div>
  )
}
