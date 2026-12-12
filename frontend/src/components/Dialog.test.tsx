import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState, type ReactNode } from 'react'
import { Dialog } from './Dialog'

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'

function Harness({ onConfirm }: { onConfirm: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <p>Page content</p>
      <button type="button" onClick={() => { setOpen(true) }}>
        Open booking
      </button>
      <Dialog open={open} title="Book tickets" onClose={() => { setOpen(false) }}>
        <label>
          Tickets
          <input type="text" />
        </label>
        <button type="button" onClick={onConfirm}>
          Confirm
        </button>
      </Dialog>
    </>
  )
}

function renderHarness() {
  const onConfirm = vi.fn()
  render(<Harness onConfirm={onConfirm} />)
  return { onConfirm, user: userEvent.setup() }
}

function button(name: string): HTMLElement {
  const element = screen.queryByRole('button', { name })
  expect(element, `button "${name}"`).not.toBeNull()
  return element as HTMLElement
}

function openedDialog(): HTMLElement {
  const element = screen.queryByRole('dialog', { name: 'Book tickets' })
  expect(element, 'dialog "Book tickets"').not.toBeNull()
  return element as HTMLElement
}

function focusableIn(element: HTMLElement): HTMLElement[] {
  return [...element.querySelectorAll<HTMLElement>(FOCUSABLE)]
}

describe('Dialog', () => {
  it('UI-214 is a named modal with its content and a Close button', async () => {
    const { user } = renderHarness()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.queryByLabelText('Tickets')).toBeNull()

    await user.click(button('Open booking'))
    expect(openedDialog().getAttribute('aria-modal')).toBe('true')
    expect(openedDialog().contains(screen.queryByLabelText('Tickets'))).toBe(true)

    await user.click(button('Close'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('UI-215 moves focus to its first focusable element on open', async () => {
    const { user } = renderHarness()

    await user.click(button('Open booking'))

    expect(document.activeElement).toBe(focusableIn(openedDialog())[0])
  })

  it('UI-75 keeps Tab and Shift+Tab focus inside', async () => {
    const { user } = renderHarness()
    await user.click(button('Open booking'))
    const focusable = focusableIn(openedDialog())
    const first = focusable[0]
    const last = focusable[focusable.length - 1] as HTMLElement

    last.focus()
    await user.tab()
    expect(document.activeElement).toBe(first)

    await user.tab({ shift: true })
    expect(document.activeElement).toBe(last)
  })

  it('UI-76 closes on Escape without taking its action', async () => {
    const { onConfirm, user } = renderHarness()
    await user.click(button('Open booking'))
    openedDialog()

    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('UI-77 returns focus to the opener when it closes', async () => {
    const { user } = renderHarness()
    await user.click(button('Open booking'))
    await user.click(screen.queryByLabelText('Tickets') ?? document.body)
    expect(openedDialog().contains(document.activeElement)).toBe(true)

    await user.click(button('Close'))

    expect(document.activeElement).toBe(button('Open booking'))
  })

  it('UI-216 makes the background inert only while open', async () => {
    const { user } = renderHarness()
    const background = screen.getByText('Page content')

    await user.click(button('Open booking'))
    expect(background.closest('[inert]'), 'inert background').not.toBeNull()
    expect(openedDialog().closest('[inert]')).toBeNull()

    await user.click(button('Close'))
    expect(background.closest('[inert]')).toBeNull()
  })
})

// Pins for guards that a mutation check showed no test above was holding.
function renderBesideOutsideButton(children: ReactNode) {
  const onClose = vi.fn()
  const view = (open: boolean) => (
    <>
      <button type="button">Outside</button>
      <Dialog open={open} title="Book tickets" onClose={onClose}>
        {children}
      </Dialog>
    </>
  )
  const { rerender } = render(view(true))
  return {
    onClose,
    close: () => { rerender(view(false)) },
    reopen: () => { rerender(view(true)) },
    user: userEvent.setup(),
  }
}

describe('Dialog guards', () => {
  it('UI-75 wraps from the last enabled control, skipping a disabled one', async () => {
    const { user } = renderBesideOutsideButton(
      <>
        <input type="text" aria-label="Tickets" />
        <button type="button" disabled>Confirm</button>
      </>,
    )

    screen.getByLabelText('Tickets').focus()
    await user.tab()

    expect(document.activeElement).toBe(button('Close'))
  })

  it('UI-75 wraps from a link that is last', async () => {
    const { user } = renderBesideOutsideButton(<a href="#terms">Terms</a>)

    screen.getByRole('link', { name: 'Terms' }).focus()
    await user.tab()

    expect(document.activeElement).toBe(button('Close'))
  })

  it('UI-76 closes on Escape after a click on plain text inside', async () => {
    const { user } = renderHarness()
    await user.click(button('Open booking'))

    await user.click(screen.getByText('Book tickets'))
    await user.keyboard('{Escape}')

    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('UI-77 gives focus back only after the opener is no longer inert', async () => {
    const { user } = renderHarness()
    const opener = button('Open booking')
    await user.click(opener)
    const inertWhenFocused: boolean[] = []
    opener.addEventListener('focus', () => {
      inertWhenFocused.push(opener.closest('[inert]') !== null)
    })

    await user.click(button('Close'))

    expect(inertWhenFocused).toStrictEqual([false])
  })

  it('UI-217 tabs in normal order between the edges', async () => {
    const { user } = renderBesideOutsideButton(
      <>
        <input type="text" aria-label="Tickets" />
        <button type="button">Confirm</button>
      </>,
    )

    await user.tab()
    expect(document.activeElement).toBe(screen.getByLabelText('Tickets'))

    await user.tab()
    await user.tab({ shift: true })
    expect(document.activeElement).toBe(screen.getByLabelText('Tickets'))
  })

  it('UI-218 ignores Escape once closed', async () => {
    const { close, onClose, user } = renderBesideOutsideButton(null)

    close()
    await user.keyboard('{Escape}')

    expect(onClose).not.toHaveBeenCalled()
  })

  it('UI-219 leaves an element that was already inert alone', () => {
    const { close, reopen } = renderBesideOutsideButton(null)
    close()
    const alreadyInert = document.body.appendChild(document.createElement('div'))
    alreadyInert.setAttribute('inert', '')

    reopen()
    close()

    expect(alreadyInert.hasAttribute('inert')).toBe(true)
    alreadyInert.remove()
  })

  it('UI-220 stays open when the backdrop is clicked', async () => {
    const { onClose, user } = renderBesideOutsideButton(null)

    await user.click(openedDialog().parentElement as HTMLElement)

    expect(onClose).not.toHaveBeenCalled()
  })
})
