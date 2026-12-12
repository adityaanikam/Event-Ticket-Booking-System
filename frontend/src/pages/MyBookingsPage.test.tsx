import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { API_URL } from '../api/config'
import { SESSION_TOKEN_KEY } from '../auth/session'
import { formatEventDate } from '../domain/formatEventDate'
import { freezeClockAt, restoreRealClock } from '../test/clock'
import { errorResponse, jsonResponse, onlyFetchCall, restoreFetch, stubFetch, type FetchMock } from '../test/fetchMock'
import { buildToken } from '../test/token'
import { MyBookingsPage } from './MyBookingsPage'

const NOW = '2027-06-15T12:00:00Z'
const UPCOMING = '2027-07-20T18:30:00Z'
const STARTED = '2027-05-10T14:00:00Z'
const BOOKED_AT = '2027-04-01T09:15:00Z'
const ONE_HOUR_SECONDS = 3600

function aBooking(name: string, overrides: { status?: string; startsAt?: string } = {}) {
  return {
    id: `id-${name}`,
    tickets: 2,
    unit_price: '750.00',
    total_price: '1500.00',
    booked_at: BOOKED_AT,
    status: overrides.status ?? 'confirmed',
    event: {
      id: `event-${name}`,
      event_code: `CODE-${name}`,
      name,
      venue: `${name} Hall`,
      starts_at: overrides.startsAt ?? UPCOMING,
    },
  }
}

function bookingsResponse(...bookings: ReturnType<typeof aBooking>[]): Response {
  return jsonResponse(200, bookings)
}

function listedNames(): (string | null)[] {
  return screen
    .queryAllByRole('listitem')
    .map((item) => within(item).getByRole('heading').textContent)
}

async function findBooking(name: string): Promise<HTMLElement> {
  const heading = await screen.findByRole('heading', { name })
  const item = heading.closest('li')
  expect(item, `list item for "${name}"`).not.toBeNull()
  return item as HTMLElement
}

function expectTime(container: HTMLElement, isoInstant: string) {
  const time = container.querySelector(`time[datetime="${isoInstant}"]`)
  expect(time, `<time> for ${isoInstant}`).not.toBeNull()
  const { day, month, year, time: clock } = formatEventDate(isoInstant)
  for (const part of [day, month, year, clock]) {
    expect(time).toHaveTextContent(part)
  }
}

let fetchMock: FetchMock
let token: string

beforeEach(() => {
  token = buildToken({
    sub: '6f1c2d3e-0000-4000-8000-000000000001',
    role: 'user',
    exp: Math.floor(new Date(NOW).getTime() / 1000) + ONE_HOUR_SECONDS,
  })
  freezeClockAt(NOW)
  sessionStorage.setItem(SESSION_TOKEN_KEY, token)
  fetchMock = stubFetch()
})

afterEach(() => {
  restoreRealClock()
  restoreFetch()
  sessionStorage.clear()
})

describe('MyBookingsPage', () => {
  it('UI-30 renders the details of each booking', async () => {
    fetchMock.mockResolvedValue(
      bookingsResponse(aBooking('Jazz'), aBooking('Opera', { status: 'cancelled' })),
    )

    render(<MyBookingsPage />)

    for (const [name, status] of [
      ['Jazz', 'Confirmed'],
      ['Opera', 'Cancelled'],
    ] as const) {
      const booking = await findBooking(name)
      expect(booking).toHaveTextContent(`${name} Hall`)
      expect(booking).toHaveTextContent(/2 tickets/)
      expect(booking).toHaveTextContent('1,500.00')
      expect(booking).toHaveTextContent(status)
      expect(booking.querySelectorAll('time')).toHaveLength(2)
    }
  })

  it('UI-31 shows loading, empty and error states', async () => {
    fetchMock.mockResolvedValueOnce(bookingsResponse())
    const empty = render(<MyBookingsPage />)

    expect(screen.queryByRole('status')).toHaveTextContent(/loading/i)
    expect(await screen.findByText('You have no bookings')).toBeInTheDocument()
    empty.unmount()

    fetchMock.mockResolvedValueOnce(errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'))
    render(<MyBookingsPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong on our side. Please try again in a moment.',
    )
    expect(screen.queryByText('You have no bookings')).not.toBeInTheDocument()
  })

  it('UI-231 loads my bookings once, with the token, in the server order', async () => {
    fetchMock.mockResolvedValue(bookingsResponse(aBooking('Zumba'), aBooking('Ballet'), aBooking('Magic')))

    render(<MyBookingsPage />)

    await screen.findByRole('heading', { name: 'Magic' })
    expect(listedNames()).toStrictEqual(['Zumba', 'Ballet', 'Magic'])
    const { url, init, headers } = onlyFetchCall(fetchMock)
    expect(url).toBe(`${API_URL}/api/bookings/me`)
    expect(init.method).toBe('GET')
    expect(headers.get('Authorization')).toBe(`Bearer ${token}`)
  })

  it('UI-232 formats local times, the total in INR and the status', async () => {
    fetchMock.mockResolvedValue(bookingsResponse(aBooking('Jazz')))

    render(<MyBookingsPage />)

    const booking = await findBooking('Jazz')
    expectTime(booking, UPCOMING)
    expectTime(booking, BOOKED_AT)
    expect(booking).toHaveTextContent('₹1,500.00')
    expect(within(booking).getByText('Confirmed')).toBeInTheDocument()
  })

  it('UI-233 filters the list by status and time without a new request', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValueOnce(
      bookingsResponse(
        aBooking('Upcoming'),
        aBooking('Dropped', { status: 'cancelled' }),
        aBooking('Attended', { startsAt: STARTED }),
        aBooking('Missed', { status: 'cancelled', startsAt: STARTED }),
      ),
    )
    const full = render(<MyBookingsPage />)
    await screen.findByRole('heading', { name: 'Upcoming' })

    const filters = within(screen.getByRole('group', { name: 'Filter bookings' }))
    const button = (name: string) => filters.getByRole('button', { name })
    expect(button('All')).toHaveAttribute('aria-pressed', 'true')

    // Past and Confirmed are judged when the bookings arrived, not when the button is clicked.
    vi.setSystemTime(new Date('2027-08-01T00:00:00Z'))

    for (const [filter, names] of [
      ['Confirmed', ['Upcoming']],
      ['Cancelled', ['Dropped', 'Missed']],
      ['Past', ['Attended', 'Missed']],
      ['All', ['Upcoming', 'Dropped', 'Attended', 'Missed']],
    ] as const) {
      await user.click(button(filter))
      expect(listedNames(), filter).toStrictEqual(names)
      expect(button(filter)).toHaveAttribute('aria-pressed', 'true')
    }
    expect(fetchMock).toHaveBeenCalledTimes(1)
    full.unmount()

    fetchMock.mockResolvedValueOnce(bookingsResponse(aBooking('Upcoming')))
    render(<MyBookingsPage />)
    await screen.findByRole('heading', { name: 'Upcoming' })
    await user.click(screen.getByRole('button', { name: 'Cancelled' }))

    expect(screen.getByText('No bookings match this filter')).toBeInTheDocument()
  })
})

describe('MyBookingsPage cancelling', () => {
  it('UI-236 reloads after a cancel without a loading state, keeping the filter', async () => {
    const user = userEvent.setup()
    const soon = '2027-06-15T12:10:00Z'
    let answerReload: (response: Response) => void = () => undefined
    fetchMock
      .mockResolvedValueOnce(
        bookingsResponse(aBooking('Jazz'), aBooking('Opera', { startsAt: soon }), aBooking('Gone', { startsAt: STARTED })),
      )
      .mockResolvedValueOnce(jsonResponse(200, {}))
      .mockReturnValueOnce(
        new Promise<Response>((done) => {
          answerReload = done
        }),
      )
    render(<MyBookingsPage />)
    const jazz = await findBooking('Jazz')

    // Opera starts before the next click, but is judged at the time the bookings arrived.
    vi.setSystemTime(new Date('2027-06-15T12:30:00Z'))
    await user.click(screen.getByRole('button', { name: 'Confirmed' }))

    const opera = await findBooking('Opera')
    expect(within(opera).queryByRole('button', { name: 'Cancel' })).toBeInTheDocument()

    await user.click(within(jazz).getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Yes, cancel' }))

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(3)
    })
    expect(fetchMock.mock.calls[2]?.[0]).toBe(`${API_URL}/api/bookings/me`)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(listedNames()).toStrictEqual(['Jazz', 'Opera'])

    answerReload(
      bookingsResponse(aBooking('Jazz', { status: 'cancelled' }), aBooking('Opera', { startsAt: soon })),
    )

    // Opera had started by the time the reload arrived, so it is no longer upcoming.
    expect(await screen.findByText('No bookings match this filter')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Confirmed' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('UI-238 ignores a reload that answers after a later one', async () => {
    const user = userEvent.setup()
    const answers: ((response: Response) => void)[] = []
    const pendingReload = () =>
      new Promise<Response>((done) => {
        answers.push(done)
      })
    fetchMock
      .mockResolvedValueOnce(bookingsResponse(aBooking('Jazz'), aBooking('Opera')))
      .mockResolvedValueOnce(jsonResponse(200, {}))
      .mockImplementationOnce(pendingReload)
      .mockResolvedValueOnce(jsonResponse(200, {}))
      .mockImplementationOnce(pendingReload)
    render(<MyBookingsPage />)

    for (const [name, calls] of [
      ['Jazz', 3],
      ['Opera', 5],
    ] as const) {
      await user.click(within(await findBooking(name)).getByRole('button', { name: 'Cancel' }))
      await user.click(screen.getByRole('button', { name: 'Yes, cancel' }))
      await vi.waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(calls)
      })
    }

    const [earlier, later] = answers
    await act(async () => {
      later?.(bookingsResponse(aBooking('Jazz', { status: 'cancelled' }), aBooking('Opera', { status: 'cancelled' })))
      await new Promise((settled) => setTimeout(settled, 0))
      earlier?.(bookingsResponse(aBooking('Jazz', { status: 'cancelled' }), aBooking('Opera')))
      await new Promise((settled) => setTimeout(settled, 0))
    })

    expect(within(await findBooking('Opera')).getByText('Cancelled')).toBeInTheDocument()
  })
})

describe('MyBookingsPage after a failed cancel', () => {
  it('UI-241 keeps the error in its row once the reload has arrived', async () => {
    const user = userEvent.setup()
    fetchMock
      .mockResolvedValueOnce(bookingsResponse(aBooking('Jazz')))
      .mockResolvedValueOnce(errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'))
      .mockResolvedValueOnce(bookingsResponse(aBooking('Opera'), aBooking('Jazz')))
    render(<MyBookingsPage />)

    const jazz = await findBooking('Jazz')
    // The clock is frozen, so move it on: the reload then arrives at a later time, as it would in a browser.
    vi.setSystemTime(new Date('2027-06-15T12:00:05Z'))

    await user.click(within(jazz).getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Yes, cancel' }))

    // Opera is only in the reloaded list, so finding it means the reload has been shown.
    await findBooking('Opera')
    expect(within(await findBooking('Jazz')).getByRole('alert')).toHaveTextContent(
      'Something went wrong on our side. Please try again in a moment.',
    )
  })
})

describe('MyBookingsPage headings', () => {
  it('UI-261 has a level-1 heading "My bookings" in every state', async () => {
    const title = () => screen.queryByRole('heading', { level: 1, name: 'My bookings' })

    fetchMock.mockResolvedValueOnce(bookingsResponse())
    const empty = render(<MyBookingsPage />)
    expect(title(), 'while loading').not.toBeNull()
    await screen.findByText('You have no bookings')
    expect(title(), 'when empty').not.toBeNull()
    empty.unmount()

    fetchMock.mockResolvedValueOnce(errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'))
    const failed = render(<MyBookingsPage />)
    await screen.findByRole('alert')
    expect(title(), 'after a failure').not.toBeNull()
    failed.unmount()

    fetchMock.mockResolvedValueOnce(bookingsResponse(aBooking('Jazz')))
    render(<MyBookingsPage />)
    await screen.findByRole('heading', { name: 'Jazz' })
    expect(title(), 'with bookings').not.toBeNull()
  })
})

describe('MyBookingsPage focus', () => {
  it('UI-269 moves focus to the page heading when the cancelled booking leaves the list', async () => {
    const user = userEvent.setup()
    fetchMock
      .mockResolvedValueOnce(bookingsResponse(aBooking('Jazz'), aBooking('Opera')))
      .mockResolvedValueOnce(jsonResponse(200, { id: 'id-Jazz', status: 'cancelled' }))
      .mockResolvedValueOnce(bookingsResponse(aBooking('Jazz', { status: 'cancelled' }), aBooking('Opera')))
    render(<MyBookingsPage />)
    await findBooking('Jazz')
    await user.click(screen.getByRole('button', { name: 'Confirmed' }))

    await user.click(within(await findBooking('Jazz')).getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Yes, cancel' }))
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Jazz' })).not.toBeInTheDocument()
    })

    expect(document.activeElement?.tagName).toBe('H1')
    expect(document.activeElement).toHaveTextContent('My bookings')
  })
})
