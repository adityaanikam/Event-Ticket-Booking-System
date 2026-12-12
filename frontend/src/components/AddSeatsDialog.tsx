import { useId, useState, type SubmitEvent } from 'react'
import { request } from '../api/client'
import { getToken } from '../auth/session'
import { seatsToAddError } from '../domain/eventForm'
import type { AdminEvent } from './AdminEventTable'
import { Dialog } from './Dialog'
import { formStyles } from './formStyles'
import { useEventAction } from './useEventAction'

type AddSeatsDialogProps = {
  event: AdminEvent
  open: boolean
  onClose: () => void
  onAdded: (updated: AdminEvent) => void
  onFailed: () => void
}

type FormProps = {
  eventName: string
  pending: boolean
  failureMessage: string | null
  onAdd: (seats: number) => void
}

// Mounted only while the dialog is open, so every opening starts with an empty field.
function AddSeatsForm({ eventName, pending, failureMessage, onAdd }: FormProps) {
  const [text, setText] = useState('')
  const [error, setError] = useState<string>()
  const fieldId = useId()
  const errorId = useId()

  function handleSubmit(submit: SubmitEvent<HTMLFormElement>) {
    submit.preventDefault()
    const invalid = seatsToAddError(text)
    setError(invalid)
    if (invalid === undefined) {
      onAdd(Number(text.trim()))
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit} className={`${formStyles.card} ${formStyles.form}`}>
      {failureMessage !== null && <p role="alert" className={formStyles.notice}>{failureMessage}</p>}
      <p className="font-medium wrap-break-word">{eventName}</p>
      <div className={formStyles.field}>
        <label htmlFor={fieldId}>Seats to add</label>
        <input
          id={fieldId}
          type="text"
          inputMode="numeric"
          className={`${formStyles.input} font-mono`}
          value={text}
          aria-invalid={error === undefined ? undefined : true}
          aria-describedby={error === undefined ? undefined : errorId}
          onChange={(change) => {
            setText(change.target.value)
          }}
        />
        {error !== undefined && <p id={errorId} className={formStyles.error}>{error}</p>}
      </div>
      <button type="submit" className={formStyles.button} disabled={pending}>
        Add seats
      </button>
    </form>
  )
}

export function AddSeatsDialog({ event, open, onClose, onAdded, onFailed }: AddSeatsDialogProps) {
  const { pending, failureMessage, run, dismiss } = useEventAction(onFailed)

  function add(seats: number) {
    run(async () => {
      const token = getToken()
      const options = { method: 'POST', body: { seats }, ...(token !== null && { token }) }
      onAdded(await request<AdminEvent>(`/api/events/${event.id}/add-seats`, options))
    })
  }

  function close() {
    dismiss()
    onClose()
  }

  return (
    <Dialog open={open} title="Add seats" onClose={close}>
      <AddSeatsForm eventName={event.name} pending={pending} failureMessage={failureMessage} onAdd={add} />
    </Dialog>
  )
}
