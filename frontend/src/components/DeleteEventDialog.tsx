import { request } from '../api/client'
import { getToken } from '../auth/session'
import type { AdminEvent } from './AdminEventTable'
import { Dialog } from './Dialog'
import { formStyles } from './formStyles'
import { useEventAction } from './useEventAction'

type DeleteEventDialogProps = {
  event: AdminEvent
  open: boolean
  onClose: () => void
  onDeleted: () => void
  onFailed: () => void
}

export function DeleteEventDialog({ event, open, onClose, onDeleted, onFailed }: DeleteEventDialogProps) {
  const { pending, failureMessage, run, dismiss } = useEventAction(onFailed)

  function remove() {
    run(async () => {
      const token = getToken()
      const options = { method: 'DELETE', ...(token !== null && { token }) }
      await request(`/api/events/${event.id}`, options)
      onDeleted()
    })
  }

  function close() {
    dismiss()
    onClose()
  }

  return (
    <Dialog open={open} title="Delete event" onClose={close}>
      <div className={`${formStyles.card} ${formStyles.form}`}>
        {failureMessage !== null && <p role="alert" className={formStyles.notice}>{failureMessage}</p>}
        <p className="wrap-break-word">Delete {event.name}? This cannot be undone.</p>
        <button type="button" className={formStyles.button} disabled={pending} onClick={remove}>
          Delete
        </button>
      </div>
    </Dialog>
  )
}
