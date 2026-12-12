import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { API_URL } from '../api/config'
import { SESSION_TOKEN_KEY } from '../auth/session'
import { formatEventDate } from '../domain/formatEventDate'
import { errorResponse, jsonResponse, onlyFetchCall, restoreFetch, stubFetch, type FetchMock } from '../test/fetchMock'
import { buildToken } from '../test/token'
import { AdminEventsPage } from './AdminEventsPage'

const ONE_HOUR_SECONDS = 3600
const TOKEN = buildToken({
  sub: '6f1c2d3e-0000-4000-8000-000000000001',
  role: 'admin',
  exp: Math.floor(Date.now() / 1000) + ONE_HOUR_SECONDS,
})

function anEvent(name: string, overrides: { startsAt?: string; price?: string; seats?: number } = {}) {
  return {
    id: `id-${name}`,
    event_code: `CODE-${name}`,
    name,
    venue: `${name} Hall`,
    category: `${name} Category`,
    starts_at: overrides.startsAt ?? '2099-12-31T20:00:00Z',
    ticket_price: overrides.price ?? '1500.00',
    seats_available: overrides.seats ?? 120,
  }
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

describe('AdminEventsPage', () => {
  it('UI-243 loads upcoming events with the token', () => {
    fetchMock.mockResolvedValue(jsonResponse(200, []))

    render(<AdminEventsPage />)

    const { url, init, headers } = onlyFetchCall(fetchMock)
    expect(url).toBe(`${API_URL}/api/events`)
    expect(init.method).toBe('GET')
    expect(headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
  })

  it('UI-244 lists events in a table', async () => {
    const startsAt = ['2099-12-31T20:00:00Z', '2099-01-05T09:30:00Z'] as const
    fetchMock.mockResolvedValue(
      jsonResponse(200, [
        anEvent('Jazz', { startsAt: startsAt[0] }),
        anEvent('Opera', { startsAt: startsAt[1], price: '250000.50', seats: 0 }),
      ]),
    )

    render(<AdminEventsPage />)

    const table = await screen.findByRole('table', { name: 'Events' })
    const headers = within(table).getAllByRole('columnheader')
    expect(headers.map((header) => header.textContent)).toEqual([
      'Code', 'Name', 'Venue', 'Category', 'Starts', 'Price', 'Seats',
    ])
    const rows = within(table).getAllByRole('row').slice(1)
    const cells = rows.map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent))
    expect(cells.map(([code, name, venue, category, , price, seats]) => [code, name, venue, category, price, seats]))
      .toEqual([
        ['CODE-Jazz', 'Jazz', 'Jazz Hall', 'Jazz Category', '₹1,500.00', '120'],
        ['CODE-Opera', 'Opera', 'Opera Hall', 'Opera Category', '₹2,50,000.50', '0'],
      ])
    startsAt.forEach((instant, index) => {
      const { day, month, year, time } = formatEventDate(instant)
      for (const part of [day, month, year, time]) {
        expect(cells[index]?.[4]).toContain(part)
      }
    })
  })

  it('UI-245 shows loading and then the empty state in the same status element', async () => {
    let respond: (response: Response) => void = () => undefined
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        respond = resolve
      }),
    )

    render(<AdminEventsPage />)

    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading events…')
    expect(screen.queryByRole('table')).toBeNull()

    await act(async () => {
      respond(jsonResponse(200, []))
      await Promise.resolve()
    })

    await vi.waitFor(() => {
      expect(status).toHaveTextContent('No upcoming events')
    })
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('UI-246 shows the error and retries', async () => {
    fetchMock
      .mockResolvedValueOnce(errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'))
      .mockResolvedValueOnce(jsonResponse(200, [anEvent('Jazz')]))

    render(<AdminEventsPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong on our side. Please try again in a moment.',
    )

    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByRole('table', { name: 'Events' })).toHaveTextContent('CODE-Jazz')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('UI-244 keeps the server order even when it is not alphabetical', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, [anEvent('Zumba'), anEvent('Ballet'), anEvent('Magic')]))

    render(<AdminEventsPage />)

    const table = await screen.findByRole('table', { name: 'Events' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((row) => within(row).getAllByRole('cell')[1]?.textContent)).toEqual(['Zumba', 'Ballet', 'Magic'])
  })

  it('UI-245 shows loading while a retry is pending', async () => {
    fetchMock
      .mockResolvedValueOnce(errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'))
      .mockReturnValueOnce(new Promise<Response>(() => undefined))

    render(<AdminEventsPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }))

    expect(screen.getByRole('status')).toHaveTextContent('Loading events…')
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
