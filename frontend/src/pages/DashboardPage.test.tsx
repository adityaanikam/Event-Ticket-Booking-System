import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { API_URL } from '../api/config'
import { SESSION_TOKEN_KEY } from '../auth/session'
import { messageForError } from '../domain/errors'
import {
  errorResponse,
  jsonResponse,
  onlyFetchCall,
  restoreFetch,
  stubFetch,
  type FetchMock,
} from '../test/fetchMock'
import { buildToken } from '../test/token'
import { DashboardPage } from './DashboardPage'

const SEARCH_URL = `${API_URL}/api/events/search`
const ONE_HOUR_SECONDS = 3600
const TOKEN = buildToken({
  sub: '6f1c2d3e-0000-4000-8000-000000000001',
  role: 'user',
  exp: Math.floor(Date.now() / 1000) + ONE_HOUR_SECONDS,
})

function anEvent(name: string) {
  return {
    id: `id-${name}`,
    event_code: `CODE-${name}`,
    name,
    venue: `${name} Hall`,
    category: `${name} Category`,
    starts_at: '2099-12-31T20:00:00Z',
    ticket_price: '1500.00',
    seats_available: 120,
  }
}

function eventsResponse(...names: string[]): Response {
  return jsonResponse(200, names.map(anEvent))
}

function serverError(): Response {
  return errorResponse(500, 'INTERNAL_ERROR', 'Internal server error')
}

function pendingResponse() {
  let resolve: (response: Response) => void = () => undefined
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function eventNames(): (string | null)[] {
  return screen
    .queryAllByRole('article')
    .map((card) => within(card).getByRole('heading').textContent)
}

async function expectEvents(...names: string[]) {
  await waitFor(() => {
    expect(eventNames()).toStrictEqual(names)
  })
}

function control(role: 'searchbox' | 'button', name: string): HTMLElement {
  const element = screen.queryByRole(role, { name })
  expect(element, `${role} "${name}"`).not.toBeNull()
  return element as HTMLElement
}

function requestedUrl(fetchMock: FetchMock, call: number): URL {
  const input = fetchMock.mock.calls[call]?.[0]
  expect(input, `fetch call ${String(call + 1)}`).toBeTypeOf('string')
  return new URL(input as string)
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

describe('DashboardPage', () => {
  it('UI-201 loads the upcoming events on open with one authorised search', async () => {
    fetchMock.mockResolvedValue(eventsResponse())

    render(<DashboardPage />)

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled()
    })
    const { url, init, headers } = onlyFetchCall(fetchMock)
    expect(url).toBe(SEARCH_URL)
    expect(init.method).toBe('GET')
    expect(headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
  })

  it('UI-10 renders a card with all details for each event', async () => {
    fetchMock.mockResolvedValue(eventsResponse('Jazz', 'Rock'))

    render(<DashboardPage />)

    await expectEvents('Jazz', 'Rock')
    const [jazz] = screen.getAllByRole('article')
    const card = within(jazz as HTMLElement)
    expect(card.queryByText('Jazz Hall')).not.toBeNull()
    expect(card.queryByText('Jazz Category')).not.toBeNull()
    expect(card.queryByText('₹1,500.00')).not.toBeNull()
    expect(card.queryByText('120 seats left')).not.toBeNull()
    expect(jazz?.querySelector('time')?.getAttribute('datetime')).toBe('2099-12-31T20:00:00Z')
  })

  it('UI-11 shows loading, then an error with retry, then the empty state', async () => {
    const first = pendingResponse()
    fetchMock.mockReturnValueOnce(first.promise).mockResolvedValueOnce(eventsResponse())
    const user = userEvent.setup()

    render(<DashboardPage />)

    expect(screen.queryByRole('status')).not.toBeNull()
    expect(screen.getByRole('status').textContent).toMatch(/loading/i)
    expect(screen.queryByText('No upcoming events')).toBeNull()

    first.resolve(serverError())
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeNull()
    })
    expect(screen.queryByRole('status')).toBeNull()

    await user.click(control('button', 'Retry'))

    await waitFor(() => {
      expect(screen.queryByText('No upcoming events')).not.toBeNull()
    })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('UI-202 searches with the submitted filters and retries them', async () => {
    fetchMock
      .mockResolvedValueOnce(eventsResponse('Old'))
      .mockResolvedValueOnce(serverError())
      .mockResolvedValueOnce(eventsResponse('New'))
    const user = userEvent.setup()
    render(<DashboardPage />)
    await expectEvents('Old')

    await user.type(control('searchbox', 'Search events'), 'rock & roll')
    await user.type(screen.getByLabelText('From'), '2027-01-01')
    await user.click(control('button', 'Search'))
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeNull()
    })
    await user.click(control('button', 'Retry'))

    await expectEvents('New')
    for (const call of [1, 2]) {
      const url = requestedUrl(fetchMock, call)
      expect(`${url.origin}${url.pathname}`).toBe(SEARCH_URL)
      expect([...url.searchParams].sort()).toStrictEqual([
        ['date_from', '2027-01-01'],
        ['name', 'rock & roll'],
      ])
    }
  })

  it('UI-203 ignores a late response from an older search', async () => {
    const older = pendingResponse()
    fetchMock
      .mockResolvedValueOnce(eventsResponse())
      .mockReturnValueOnce(older.promise)
      .mockResolvedValueOnce(eventsResponse('Latest'))
    const user = userEvent.setup()
    render(<DashboardPage />)
    await waitFor(() => {
      expect(screen.queryByText('No upcoming events')).not.toBeNull()
    })

    await user.type(control('searchbox', 'Search events'), 'old')
    await user.click(control('button', 'Search'))
    await user.click(control('button', 'Clear'))
    await expectEvents('Latest')

    await act(async () => {
      older.resolve(eventsResponse('Stale'))
      await new Promise((done) => setTimeout(done, 0))
    })

    expect(eventNames()).toStrictEqual(['Latest'])
  })

  it('UI-203 ignores a late failure from an older search', async () => {
    const older = pendingResponse()
    fetchMock
      .mockResolvedValueOnce(eventsResponse())
      .mockReturnValueOnce(older.promise)
      .mockResolvedValueOnce(eventsResponse('Latest'))
    const user = userEvent.setup()
    render(<DashboardPage />)
    await waitFor(() => {
      expect(screen.queryByText('No upcoming events')).not.toBeNull()
    })
    await user.click(control('button', 'Search'))
    await user.click(control('button', 'Clear'))
    await expectEvents('Latest')

    await act(async () => {
      older.resolve(serverError())
      await new Promise((done) => setTimeout(done, 0))
    })

    expect(screen.queryByRole('alert')).toBeNull()
    expect(eventNames()).toStrictEqual(['Latest'])
  })

  it('UI-205 searches again for unchanged filters', async () => {
    fetchMock
      .mockResolvedValueOnce(eventsResponse())
      .mockResolvedValueOnce(eventsResponse('First'))
      .mockResolvedValueOnce(eventsResponse('Second'))
    const user = userEvent.setup()
    render(<DashboardPage />)
    await user.type(control('searchbox', 'Search events'), 'jazz')

    await user.click(control('button', 'Search'))
    await expectEvents('First')
    await user.click(control('button', 'Search'))

    await expectEvents('Second')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('UI-206 shows loading in place of the old results during a new search', async () => {
    fetchMock.mockResolvedValueOnce(eventsResponse('Old')).mockReturnValueOnce(pendingResponse().promise)
    const user = userEvent.setup()
    render(<DashboardPage />)
    await expectEvents('Old')

    await user.click(control('button', 'Search'))

    expect(screen.queryByRole('status')).not.toBeNull()
    expect(eventNames()).toStrictEqual([])
  })

  it('UI-207 shows the fixed message for a server error, not the server text', async () => {
    fetchMock.mockResolvedValue(serverError())

    render(<DashboardPage />)

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeNull()
    })
    expect(screen.getByRole('alert').textContent).toBe(
      messageForError({ kind: 'api', code: 'INTERNAL_ERROR', message: 'Internal server error' }),
    )
    expect(screen.queryByText('Internal server error')).toBeNull()
  })

  it('UI-208 marks an event that has already started', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, [{ ...anEvent('Past'), starts_at: '2000-01-01T00:00:00Z' }]))

    render(<DashboardPage />)

    await expectEvents('Past')
    expect(screen.queryByText('Started')).not.toBeNull()
  })

  it('UI-209 shows the hero', () => {
    fetchMock.mockReturnValue(pendingResponse().promise)

    render(<DashboardPage />)

    expect(screen.queryByRole('heading', { level: 1, name: 'Find your next event' })).not.toBeNull()
  })

  it('UI-211 disables Search until the latest search succeeds or fails', async () => {
    const load = pendingResponse()
    const retry = pendingResponse()
    const older = pendingResponse()
    const latest = pendingResponse()
    fetchMock
      .mockReturnValueOnce(load.promise)
      .mockReturnValueOnce(retry.promise)
      .mockReturnValueOnce(older.promise)
      .mockReturnValueOnce(latest.promise)
    const user = userEvent.setup()
    const searchDisabled = () => control('button', 'Search').hasAttribute('disabled')
    const settle = (pending: ReturnType<typeof pendingResponse>, response: Response) =>
      act(async () => {
        pending.resolve(response)
        await new Promise((done) => setTimeout(done, 0))
      })

    render(<DashboardPage />)
    expect(searchDisabled()).toBe(true)
    await settle(load, serverError())
    expect(searchDisabled()).toBe(false)

    await user.click(control('button', 'Retry'))
    expect(searchDisabled()).toBe(true)
    await settle(retry, eventsResponse())
    expect(searchDisabled()).toBe(false)

    await user.click(control('button', 'Search'))
    await user.click(control('button', 'Clear'))
    await settle(older, eventsResponse('Stale'))
    expect(searchDisabled()).toBe(true)
    await settle(latest, eventsResponse('Latest'))
    expect(searchDisabled()).toBe(false)
  })

  it('UI-212 announces the empty result in the status that showed loading', async () => {
    fetchMock.mockResolvedValue(eventsResponse())

    render(<DashboardPage />)
    const status = screen.getByRole('status')

    await waitFor(() => {
      expect(screen.queryByText('No upcoming events')).not.toBeNull()
    })
    expect(screen.queryByRole('status')).toBe(status)
    expect(status.textContent).toBe('No upcoming events')
  })

  it('UI-207 shows the network message when the server cannot be reached', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    render(<DashboardPage />)

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeNull()
    })
    expect(screen.getByRole('alert').textContent).toBe(messageForError({ kind: 'network' }))
  })

  it('UI-207 shows the server message for any other error code', async () => {
    fetchMock.mockResolvedValue(errorResponse(422, 'VALIDATION_ERROR', 'date_from must not be after date_to'))

    render(<DashboardPage />)

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeNull()
    })
    expect(screen.getByRole('alert').textContent).toBe('date_from must not be after date_to')
  })

  it('UI-213 shows the empty message neither beside an error nor beside results', async () => {
    fetchMock.mockResolvedValueOnce(serverError()).mockResolvedValueOnce(eventsResponse('Jazz'))
    const user = userEvent.setup()

    render(<DashboardPage />)
    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeNull()
    })
    expect(screen.queryByText('No upcoming events')).toBeNull()

    await user.click(control('button', 'Retry'))

    await expectEvents('Jazz')
    expect(screen.queryByText('No upcoming events')).toBeNull()
  })
})

describe('DashboardPage booking', () => {
  const booked = { id: 'bk-123', tickets: 1, total_price: '1500.00' }

  function seats(count: number): Response {
    return jsonResponse(200, [{ ...anEvent('Jazz'), seats_available: count }, anEvent('Rock')])
  }

  async function openDrawer(user: ReturnType<typeof userEvent.setup>, card: number) {
    await waitFor(() => {
      expect(screen.queryAllByRole('article')).toHaveLength(2)
    })
    const article = screen.getAllByRole('article')[card] as HTMLElement
    const book = within(article).queryByRole('button', { name: 'Book' })
    expect(book, 'Book button').not.toBeNull()
    await user.click(book as HTMLElement)
  }

  it('UI-228 opens the drawer for the event whose Book was clicked', async () => {
    fetchMock.mockResolvedValue(seats(5))
    const user = userEvent.setup()
    render(<DashboardPage />)

    await openDrawer(user, 1)

    const dialog = screen.getByRole('dialog', { name: 'Book tickets' })
    expect(within(dialog).queryByText('Rock')).not.toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(eventNames()).toStrictEqual(['Jazz', 'Rock'])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('UI-229 refreshes the seats after a booking without closing the drawer', async () => {
    const refresh = pendingResponse()
    fetchMock
      .mockResolvedValueOnce(seats(5))
      .mockResolvedValueOnce(jsonResponse(201, booked))
      .mockReturnValueOnce(refresh.promise)
    const user = userEvent.setup()
    render(<DashboardPage />)
    await openDrawer(user, 0)

    await user.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(3)
    })
    expect(requestedUrl(fetchMock, 2).href).toBe(requestedUrl(fetchMock, 0).href)
    expect(screen.queryByText('Loading events…')).toBeNull()
    await act(async () => {
      refresh.resolve(seats(4))
      await new Promise((done) => setTimeout(done, 0))
    })
    expect(screen.queryByText('Only 4 left')).not.toBeNull()
    expect(screen.queryByRole('heading', { name: 'Booking confirmed' })).not.toBeNull()
  })

  it('UI-227 cannot book an event twice by opening another in between', async () => {
    fetchMock.mockResolvedValueOnce(seats(5)).mockReturnValue(pendingResponse().promise)
    const user = userEvent.setup()
    render(<DashboardPage />)
    await openDrawer(user, 0)
    await user.click(screen.getByRole('button', { name: 'Confirm' }))
    await user.click(screen.getByRole('button', { name: 'Close' }))

    await openDrawer(user, 1)
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Close' }))
    await openDrawer(user, 0)

    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
