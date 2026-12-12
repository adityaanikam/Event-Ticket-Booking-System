import { useState } from 'react'
import { messageForThrown } from './messageForThrown'

/** One request at a time about one event; it outlives its dialog being closed. */
export function useEventAction(onFailed: () => void) {
  const [pending, setPending] = useState(false)
  const [failureMessage, setFailureMessage] = useState<string | null>(null)

  async function send(call: () => Promise<void>) {
    try {
      await call()
    } catch (error) {
      setFailureMessage(messageForThrown(error))
      onFailed()
    }
    setPending(false)
  }

  function run(call: () => Promise<void>) {
    // Enter in a field can submit without clicking the disabled button.
    if (!pending) {
      setFailureMessage(null)
      setPending(true)
      void send(call)
    }
  }

  function dismiss() {
    setFailureMessage(null)
  }

  return { pending, failureMessage, run, dismiss }
}
