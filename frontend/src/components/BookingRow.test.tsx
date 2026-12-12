import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { API_URL } from '../api/config'
import { SESSION_TOKEN_KEY } from '../auth/session'
import type { BookingStatus } from '../domain/booking'
import { errorResponse, jsonResponse, onlyFetchCall, restoreFetch, stubFetch, type FetchMock } from '../test/fetchMock'
import { buildToken } from '../test/token'
import { BookingRow } from './BookingRow'

const NOW = new Date('2027-06-15T12:00:00Z')
const UPCOMING = '2027-07-20T18:30:00Z'
const ONE_HOUR_SECONDS = 3600
const TOKEN = buildToken({
  sub: '6f1c2d3e-0000-4000-8000-000000000001',
  role: 'user',
  exp: Math.floor(Date.now() / 1000) + ONE_HOUR_SECONDS,
})

function aBooking(overrides: { status?: BookingStatus; startsAt?: string } = {}) {
  return {
    id: 'booking-1',
    tickets: 2,
    total_price: '1500.00',
    booked_at: '2027-04-01T09:15:00Z',
    status: overrides.status ?? 'confirmed',
    event: { name: 'Jazz Night', venue: 'Prithvi Theatre', starts_at: overrides.startsAt ?? UPCOMING },
  }
}

function row(booking: ReturnType<typeof aBooking>, onRefresh: () => void = () => undefined) {
  return <BookingRow booking={booking} now={NOW} onRefresh={onRefresh} />
}

function cancelButton(): HTMLElement | null {
  return screen.queryByRole('button', { name: 'Cancel' })
}

async function openConfirm(user: UserEvent): Promise<HTMLElement> {
  expect(cancelButton(), '"Cancel" button').not.toBeNull()
  await user.click(cancelButton() as HTMLElement)
  return screen.getByRole('dialog', { name: 'Cancel booking?' })
}

async function confirmCancel(user: UserEvent) {
  const dialog = await openConfirm(user)
  await user.click(within(dialog).getByRole('button', { name: 'Yes, cancel' }))
}

function pendingResponse() {
  let resolve: (response: Response) => void = () => undefined
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

let fetchMock: FetchMock

beforeEach(() => {
  sessionStorage.setItem(SESSION_TOKEN_KEY, TOKEN)
  fetchMock = stubFetch()
})

afterEach(() => {
  restoreFetch()
  sessionStorage.clear()
})

describe('BookingRow', () => {
  it('UI-33 UI-67 offers Cancel only when cancellable and marks a cancelled booking VOID', () => {
    const upcoming = render(row(aBooking()))
    expect(cancelButton()).toBeInTheDocument()
    expect(screen.queryByText('VOID')).not.toBeInTheDocument()
    upcoming.unmount()

    const started = render(row(aBooking({ startsAt: NOW.toISOString() })))
    expect(cancelButton()).not.toBeInTheDocument()
    started.unmount()

    render(row(aBooking({ status: 'cancelled' })))
    expect(cancelButton()).not.toBeInTheDocument()
    expect(screen.getByText('VOID')).toBeInTheDocument()
  })

  it('UI-66 UI-234 asks to confirm, and dismissing sends nothing', async () => {
    const user = userEvent.setup()
    fetchMock.mockReturnValue(pendingResponse().promise)
    render(row(aBooking()))

    const dialog = await openConfirm(user)
    expect(dialog).toHaveTextContent('Jazz Night')
    expect(dialog).toHaveTextContent(/2 tickets/)

    await user.click(within(dialog).getByRole('button', { name: 'Keep booking' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(within(await openConfirm(user)).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await openConfirm(user)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()

    await confirmCancel(user)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('UI-34 UI-235 sends the cancel request, reloads, and hides Cancel once cancelled', async () => {
    const user = userEvent.setup()
    const answer = pendingResponse()
    fetchMock.mockReturnValue(answer.promise)
    const onRefresh = vi.fn()
    const view = render(row(aBooking(), onRefresh))

    await confirmCancel(user)

    const { url, init, headers } = onlyFetchCall(fetchMock)
    expect(url).toBe(`${API_URL}/api/bookings/booking-1/cancel`)
    expect(init.method).toBe('POST')
    expect(init.body).toBeUndefined()
    expect(headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
    expect(cancelButton()).toBeDisabled()
    expect(onRefresh).not.toHaveBeenCalled()

    answer.resolve(jsonResponse(200, { id: 'booking-1', status: 'cancelled' }))

    await waitFor(() => {
      expect(onRefresh).toHaveBeenCalledTimes(1)
    })
    expect(cancelButton()).toBeDisabled()
    view.rerender(row(aBooking({ status: 'cancelled' }), onRefresh))
    expect(cancelButton()).not.toBeInTheDocument()
    expect(screen.getByText('VOID')).toBeInTheDocument()
  })

  it('UI-35 shows a cancel error, reloads, and leaves the booking as it was', async () => {
    const user = userEvent.setup()
    const message = 'This booking is already cancelled.'
    fetchMock.mockResolvedValue(errorResponse(409, 'BOOKING_ALREADY_CANCELLED', message))
    const onRefresh = vi.fn()
    render(row(aBooking(), onRefresh))

    await confirmCancel(user)

    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(onRefresh).toHaveBeenCalledTimes(1)
    expect(cancelButton()).toBeEnabled()
    expect(screen.getByText('Confirmed')).toBeInTheDocument()
    expect(screen.queryByText('VOID')).not.toBeInTheDocument()
  })

  it('UI-36 sends one cancel for a double click and blocks another while in flight', async () => {
    const user = userEvent.setup()
    fetchMock.mockReturnValue(pendingResponse().promise)
    render(row(aBooking()))

    const dialog = await openConfirm(user)
    await user.dblClick(within(dialog).getByRole('button', { name: 'Yes, cancel' }))

    expect(cancelButton()).toBeDisabled()
    await user.click(cancelButton() as HTMLElement)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('UI-237 removes the old error when the cancel is confirmed again', async () => {
    const user = userEvent.setup()
    fetchMock
      .mockResolvedValueOnce(errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'))
      .mockReturnValueOnce(pendingResponse().promise)
    render(row(aBooking()))
    await confirmCancel(user)
    expect(await screen.findByRole('alert')).toBeInTheDocument()

    await confirmCancel(user)

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('UI-239 says 1 ticket on the row and in the confirm dialog', async () => {
    const user = userEvent.setup()
    const view = render(row({ ...aBooking(), tickets: 1 }))
    const oneTicket = /1 ticket(?!s)/

    expect(view.container).toHaveTextContent(oneTicket)
    expect(await openConfirm(user)).toHaveTextContent(oneTicket)
  })
})

describe('BookingRow VOID mark', () => {
  it('UI-240 draws VOID in vermilion, beside the status in words', () => {
    render(row(aBooking({ status: 'cancelled' })))

    expect(screen.getByText('Cancelled')).toBeInTheDocument()
    expect(screen.getByText('VOID')).toHaveClass('text-vermilion')
  })
})

describe('BookingRow focus', () => {
  it('UI-266 moves focus to the booking heading after confirming a cancel', async () => {
    const user = userEvent.setup()
    fetchMock.mockReturnValue(pendingResponse().promise)
    render(row(aBooking()))

    await confirmCancel(user)

    expect(document.activeElement?.tagName).toBe('H2')
    expect(document.activeElement).toHaveTextContent('Jazz Night')
  })
})
