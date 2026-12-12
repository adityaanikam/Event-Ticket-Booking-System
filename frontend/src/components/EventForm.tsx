import { useId, useState, type HTMLInputTypeAttribute, type SubmitEvent } from 'react'
import { ApiRequestError, request } from '../api/client'
import { getToken } from '../auth/session'
import {
  eventFieldErrors,
  toEventBody,
  toLocalStartsAt,
  type EventFieldErrors,
  type EventFields,
} from '../domain/eventForm'
import { formStyles } from './formStyles'
import { messageForThrown } from './messageForThrown'

export type EditableEvent = {
  id: string
  event_code: string
  name: string
  venue: string
  category: string
  starts_at: string
  ticket_price: string
}

type EventFormProps = {
  /** The event being edited; absent when creating one. */
  event?: EditableEvent | undefined
  onSaved: () => void
}

type Input = {
  field: keyof EventFields
  label: string
  type?: HTMLInputTypeAttribute
  inputMode?: 'decimal' | 'numeric'
}

const INPUTS: Input[] = [
  { field: 'event_code', label: 'Code' },
  { field: 'name', label: 'Name' },
  { field: 'venue', label: 'Venue' },
  { field: 'category', label: 'Category' },
  { field: 'starts_at', label: 'Starts', type: 'datetime-local' },
  { field: 'ticket_price', label: 'Price', inputMode: 'decimal' },
  { field: 'seats_available', label: 'Seats', inputMode: 'numeric' },
]

// Codes, times and figures are set in the mono face, as they are where they are shown.
const MONO_FIELDS = new Set<keyof EventFields>(['event_code', 'starts_at', 'ticket_price', 'seats_available'])

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre']

function initialFields(event: EditableEvent | undefined): EventFields {
  if (event === undefined) {
    return {
      event_code: '',
      name: '',
      venue: '',
      category: '',
      starts_at: '',
      ticket_price: '',
      seats_available: '',
    }
  }
  const { event_code, name, venue, category, ticket_price } = event
  return { event_code, name, venue, category, ticket_price, starts_at: toLocalStartsAt(event.starts_at) }
}

function useSaveEvent(eventId: string | undefined, onSaved: () => void) {
  const [pending, setPending] = useState(false)
  const [errors, setErrors] = useState<EventFieldErrors>({})
  const [failureMessage, setFailureMessage] = useState<string | null>(null)

  async function send(fields: EventFields) {
    const token = getToken()
    const options = {
      method: eventId === undefined ? 'POST' : 'PUT',
      body: toEventBody(fields),
      ...(token !== null && { token }),
    }
    try {
      await request(eventId === undefined ? '/api/events' : `/api/events/${eventId}`, options)
      onSaved()
    } catch (error) {
      if (error instanceof ApiRequestError && error.failure.kind === 'api' && error.failure.code === 'EVENT_CODE_TAKEN') {
        setErrors({ event_code: messageForThrown(error) })
      } else {
        setFailureMessage(messageForThrown(error))
      }
      setPending(false)
    }
  }

  function save(fields: EventFields) {
    // Enter in a field can submit without clicking the disabled button.
    if (pending) {
      return
    }
    const invalid = eventFieldErrors(fields)
    setErrors(invalid)
    setFailureMessage(null)
    if (Object.keys(invalid).length === 0) {
      setPending(true)
      void send(fields)
    }
  }

  return { pending, errors, failureMessage, save }
}

export function EventForm({ event, onSaved }: EventFormProps) {
  const [fields, setFields] = useState(() => initialFields(event))
  const { pending, errors, failureMessage, save } = useSaveEvent(event?.id, onSaved)
  const id = useId()
  const categoriesId = `${id}-categories`

  function handleSubmit(submit: SubmitEvent<HTMLFormElement>) {
    submit.preventDefault()
    save(fields)
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={`${formStyles.card} ${formStyles.form}`}>
      {failureMessage !== null && <p role="alert" className={formStyles.notice}>{failureMessage}</p>}
      {INPUTS.filter(({ field }) => fields[field] !== undefined).map(({ field, label, type, inputMode }) => (
        <div key={field} className={formStyles.field}>
          <label htmlFor={`${id}-${field}`}>{label}</label>
          <input
            id={`${id}-${field}`}
            type={type ?? 'text'}
            inputMode={inputMode}
            list={field === 'category' ? categoriesId : undefined}
            className={MONO_FIELDS.has(field) ? `${formStyles.input} font-mono` : formStyles.input}
            value={fields[field]}
            aria-invalid={errors[field] === undefined ? undefined : true}
            aria-describedby={errors[field] === undefined ? undefined : `${id}-${field}-error`}
            onChange={(change) => {
              setFields({ ...fields, [field]: change.target.value })
            }}
          />
          {errors[field] !== undefined && (
            <p id={`${id}-${field}-error`} className={formStyles.error}>{errors[field]}</p>
          )}
        </div>
      ))}
      <datalist id={categoriesId}>
        {CATEGORIES.map((category) => (
          <option key={category} value={category} />
        ))}
      </datalist>
      <button type="submit" className={formStyles.button} disabled={pending}>
        Save
      </button>
    </form>
  )
}
