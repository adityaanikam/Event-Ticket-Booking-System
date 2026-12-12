import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { API_URL } from '../api/config'
import { SESSION_TOKEN_KEY } from '../auth/session'
import { formatEventDate } from '../domain/formatEventDate'
import { errorResponse, jsonResponse, onlyFetchCall, restoreFetch, stubFetch, type FetchMock } from '../test/fetchMock'
import { buildToken } from '../test/token'
import { BookingDialog } from './BookingDialog'

const PLACE = { id: 'evt-1', venue: 'Town Hall', starts_at: '2030-01-02T18:30:00Z' }

function renderDialog(seats = 5) {
  const onClose = vi.fn()
  const event = { ...PLACE, name: 'Jazz Night', ticket_price: '19.99', seats_available: seats }
  const onRefresh = vi.fn()
  render(<BookingDialog event={event} open onClose={onClose} onRefresh={onRefresh} />)
  return { onClose, onRefresh, user: userEvent.setup() }
}

function button(name: string): HTMLElement {
  const element = screen.queryByRole('button', { name })
  expect(element, `button "${name}"`).not.toBeNull()
  return element as HTMLElement
}

function quantityField(): HTMLElement {
  const element = screen.queryByLabelText('Tickets')
  expect(element, 'field labelled "Tickets"').not.toBeNull()
  return element as HTMLElement
}

function total(): string {
  return screen.queryByLabelText('Total')?.textContent ?? ''
}

async function enter(user: ReturnType<typeof userEvent.setup>, quantity: string) {
  await user.clear(quantityField())
  if (quantity !== '') {
    await user.type(quantityField(), quantity)
  }
}

describe('BookingDialog', () => {
  it('UI-221 opens as "Book tickets" at one ticket', async () => {
    const { onClose, user } = renderDialog()

    expect(screen.queryByRole('dialog', { name: 'Book tickets' }), 'dialog "Book tickets"').not.toBeNull()
    expect(screen.queryByText('Jazz Night')).not.toBeNull()
    expect(quantityField()).toHaveValue('1')
    expect(button('Confirm')).toBeEnabled()

    await user.click(button('Close'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('UI-222 steps the quantity only within 1..seats left', async () => {
    const { user } = renderDialog(3)
    expect(button('Remove a ticket')).toBeDisabled()

    await user.click(button('Add a ticket'))
    expect(quantityField()).toHaveValue('2')
    await user.click(button('Add a ticket'))
    expect(quantityField()).toHaveValue('3')
    expect(button('Add a ticket')).toBeDisabled()

    await user.click(button('Remove a ticket'))
    expect(quantityField()).toHaveValue('2')

    for (const invalid of ['0', '9']) {
      await enter(user, invalid)
      expect(button('Remove a ticket')).toBeDisabled()
      expect(button('Add a ticket')).toBeDisabled()
    }
  })

  it('UI-58 rejects a quantity outside 1..seats left', async () => {
    const { user } = renderDialog(5)

    for (const invalid of ['', '0', '6', '1.5', '-1', 'abc']) {
      await enter(user, invalid)
      expect(quantityField(), `"${invalid}"`).toHaveAttribute('aria-invalid', 'true')
      expect(quantityField(), `"${invalid}"`).toHaveAccessibleDescription()
      expect(button('Confirm'), `"${invalid}"`).toBeDisabled()
    }

    await enter(user, '5')
    expect(quantityField()).not.toHaveAttribute('aria-invalid', 'true')
    expect(quantityField()).not.toHaveAccessibleDescription()
    expect(button('Confirm')).toBeEnabled()
  })

  it('UI-59 keeps the total in step with the quantity', async () => {
    const { user } = renderDialog()
    expect(total()).toBe('₹19.99')

    await enter(user, '3')
    expect(total()).toBe('₹59.97')

    await user.click(button('Remove a ticket'))
    expect(total()).toBe('₹39.98')
  })

  it('UI-223 shows no total for an invalid quantity', async () => {
    const { user } = renderDialog(5)
    expect(total()).toBe('₹19.99')

    for (const invalid of ['', '0', '6', '1.5']) {
      await enter(user, invalid)
      expect(total(), `"${invalid}"`).not.toMatch(/\d/)
      expect(screen.queryByText(/₹/), `"${invalid}"`).toBeNull()
    }
  })
})

// Pins for guards that a mutation check showed no test above was holding.
describe('BookingDialog guards', () => {
  it('UI-59 shows a large total with Indian digit grouping', async () => {
    const event = { ...PLACE, name: 'Jazz Night', ticket_price: '99999.00', seats_available: 5 }
    render(<BookingDialog event={event} open onClose={vi.fn()} onRefresh={vi.fn()} />)
    const user = userEvent.setup()

    await enter(user, '3')

    expect(total()).toBe('₹2,99,997.00')
  })

  it('UI-221 starts again at one ticket when reopened', async () => {
    const event = { ...PLACE, name: 'Jazz Night', ticket_price: '19.99', seats_available: 5 }
    const view = (open: boolean) => <BookingDialog event={event} open={open} onClose={vi.fn()} onRefresh={vi.fn()} />
    const { rerender } = render(view(true))
    const user = userEvent.setup()
    await enter(user, '4')

    rerender(view(false))
    rerender(view(true))

    expect(quantityField()).toHaveValue('1')
  })
})

describe('BookingDialog booking', () => {
  const token = buildToken({ role: 'user', exp: 4102444800 })
  const booked = {
    id: 'bk-123',
    tickets: 2,
    unit_price: '19.99',
    // Not 2 x 19.99, so the receipt can only get it from the server.
    total_price: '40.00',
    booked_at: '2029-12-01T10:00:00Z',
    status: 'confirmed',
  }
  let fetchMock: FetchMock

  beforeEach(() => {
    sessionStorage.setItem(SESSION_TOKEN_KEY, token)
    fetchMock = stubFetch()
  })

  afterEach(() => {
    restoreFetch()
    sessionStorage.clear()
  })

  async function alertSays(text: string) {
    await vi.waitFor(() => {
      expect(screen.queryByRole('alert')?.textContent).toBe(text)
    })
  }

  it('UI-224 posts the ticket count with the token', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, booked))
    const { user } = renderDialog()

    await enter(user, '2')
    await user.click(button('Confirm'))

    const call = onlyFetchCall(fetchMock)
    expect(call.url).toBe(`${API_URL}/api/events/evt-1/book`)
    expect(call.init.method).toBe('POST')
    expect(call.init.body).toBe('{"tickets":2}')
    expect(call.headers.get('Authorization')).toBe(`Bearer ${token}`)
  })

  it('UI-19 UI-225 shows a receipt and refreshes seats after booking', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, booked))
    const { onRefresh, user } = renderDialog()

    await enter(user, '2')
    await user.click(button('Confirm'))

    await vi.waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Booking confirmed' }), 'receipt heading').not.toBeNull()
    })
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Booking confirmed' }))
    const receipt = screen.getByRole('dialog').textContent
    const date = formatEventDate(PLACE.starts_at)
    for (const part of ['Jazz Night', 'Town Hall', date.day, date.month, date.year, date.time, '₹40.00', 'bk-123']) {
      expect(receipt).toContain(part)
    }
    expect(receipt).toMatch(/2 tickets|Tickets:?\s*2/)
    expect(screen.queryByLabelText('Tickets')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull()
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it('UI-60 UI-21 sends one request for repeated submits', async () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => undefined))
    const { user } = renderDialog()

    await user.dblClick(button('Confirm'))
    await user.type(quantityField(), '{Enter}{Enter}')

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(button('Confirm')).toBeDisabled()
  })

  it('UI-61 shows the message for each error code', async () => {
    const { user } = renderDialog()
    const cases = [
      ['INSUFFICIENT_SEATS', 'Not enough seats are left. Reduce the number of tickets and try again.'],
      ['EVENT_ALREADY_STARTED', 'This event has already started.'],
      ['NOT_FOUND', 'server text'],
    ] as const

    for (const [code, message] of cases) {
      fetchMock.mockResolvedValueOnce(errorResponse(409, code, 'server text'))
      await user.click(button('Confirm'))
      await alertSays(message)
    }
  })

  it('UI-20 refreshes the event after a failed booking', async () => {
    fetchMock.mockResolvedValue(errorResponse(409, 'INSUFFICIENT_SEATS', 'server text'))
    const { onRefresh, user } = renderDialog()

    await user.click(button('Confirm'))

    await vi.waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1)
    })
    expect(screen.queryByRole('heading', { name: 'Booking confirmed' })).toBeNull()
  })

  it('UI-226 can be resubmitted after a failure', async () => {
    fetchMock.mockResolvedValueOnce(errorResponse(409, 'INSUFFICIENT_SEATS', 'server text'))
    fetchMock.mockReturnValue(new Promise<Response>(() => undefined))
    const { user } = renderDialog()

    await enter(user, '3')
    await user.click(button('Confirm'))
    await alertSays('Not enough seats are left. Reduce the number of tickets and try again.')
    expect(quantityField()).toHaveValue('3')
    expect(button('Confirm')).toBeEnabled()

    await user.click(button('Confirm'))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

// Pins for guards that a mutation check showed no test above was holding.
describe('BookingDialog booking guards', () => {
  const booked = { id: 'bk-123', tickets: 1, total_price: '19.99' }
  let fetchMock: FetchMock

  beforeEach(() => {
    fetchMock = stubFetch()
  })

  afterEach(() => {
    restoreFetch()
  })

  function bookingForm(): HTMLFormElement {
    return button('Confirm').closest('form') as HTMLFormElement
  }

  it('UI-60 ignores a second submit fired directly on the form', () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => undefined))
    renderDialog()
    const form = bookingForm()

    fireEvent.submit(form)
    fireEvent.submit(form)

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('UI-224 does not reload the page on submit', () => {
    fetchMock.mockReturnValue(new Promise<Response>(() => undefined))
    renderDialog()

    const reloads = fireEvent.submit(bookingForm())

    expect(reloads).toBe(false)
  })

  it('UI-19 refreshes seats only after the server answers', async () => {
    let answer: (response: Response) => void = () => undefined
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => { answer = resolve }))
    const { onRefresh, user } = renderDialog()

    await user.click(button('Confirm'))
    expect(onRefresh).not.toHaveBeenCalled()

    answer(jsonResponse(201, booked))
    await vi.waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1)
    })
  })

  it('UI-75 UI-225 keeps Tab inside the dialog from the receipt', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, booked))
    const event = { ...PLACE, name: 'Jazz Night', ticket_price: '19.99', seats_available: 5 }
    render(
      <>
        <button type="button">Outside</button>
        <BookingDialog event={event} open onClose={vi.fn()} onRefresh={vi.fn()} />
      </>,
    )
    const user = userEvent.setup()
    await user.click(button('Confirm'))
    await vi.waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Booking confirmed' })).not.toBeNull()
    })

    await user.tab()

    expect(document.activeElement).toBe(button('Close'))
  })

  it('UI-227 cannot book twice by closing and reopening', async () => {
    let answer: (response: Response) => void = () => undefined
    fetchMock.mockReturnValue(new Promise<Response>((resolve) => { answer = resolve }))
    const event = { ...PLACE, name: 'Jazz Night', ticket_price: '19.99', seats_available: 5 }
    const view = (open: boolean) => (
      <BookingDialog event={event} open={open} onClose={vi.fn()} onRefresh={vi.fn()} />
    )
    const { rerender } = render(view(true))
    const user = userEvent.setup()
    await user.click(button('Confirm'))

    rerender(view(false))
    rerender(view(true))

    expect(button('Confirm')).toBeDisabled()
    fireEvent.submit(bookingForm())
    expect(fetchMock).toHaveBeenCalledTimes(1)

    answer(errorResponse(409, 'INSUFFICIENT_SEATS', 'server text'))
    await vi.waitFor(() => {
      expect(button('Confirm')).toBeEnabled()
    })
  })
})
