import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { formStyles } from './formStyles'

type DialogProps = {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}

const FOCUSABLE = 'a[href], button:enabled, input:enabled, select:enabled, textarea:enabled, [tabindex]:not([tabindex="-1"])'

function focusableIn(element: HTMLElement | null): HTMLElement[] {
  return [...(element?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])]
}

function DrawerPanel({ title, onClose, children }: Omit<DialogProps, 'open'>) {
  const layerRef = useRef<HTMLDivElement>(null)
  const titleId = useId()

  useEffect(() => {
    const opener = document.activeElement
    const background = [...document.body.children].filter(
      (element) => element !== layerRef.current && !element.hasAttribute('inert'),
    )
    background.forEach((element) => {
      element.setAttribute('inert', '')
    })
    focusableIn(layerRef.current)[0]?.focus()

    return () => {
      // inert has to go first: an inert element cannot take focus back.
      background.forEach((element) => {
        element.removeAttribute('inert')
      })
      if (opener instanceof HTMLElement) {
        opener.focus()
      }
    }
  }, [])

  // On the document, because a click on plain text inside the dialog leaves focus on the body.
  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (event.key !== 'Tab') {
        return
      }
      const focusable = focusableIn(layerRef.current)
      const edge = event.shiftKey ? focusable[0] : focusable.at(-1)
      if (document.activeElement === edge) {
        event.preventDefault()
        const wrapTo = event.shiftKey ? focusable.at(-1) : focusable[0]
        wrapTo?.focus()
      }
    }
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('keydown', handleKey)
    }
  }, [onClose])

  return (
    <div ref={layerRef} className="fixed inset-0 z-10 flex justify-end bg-ink/40">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-full w-full max-w-md flex-col gap-4 overflow-y-auto border-l border-grey bg-cream p-4 text-ink"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="min-w-0 text-lg font-medium wrap-break-word">
            {title}
          </h2>
          <button type="button" className={formStyles.button} onClick={onClose}>
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Dialog({ open, ...panel }: DialogProps) {
  return open ? createPortal(<DrawerPanel {...panel} />, document.body) : null
}
