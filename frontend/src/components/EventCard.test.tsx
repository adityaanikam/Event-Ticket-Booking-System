import { render, screen } from '@testing-library/react'
import { formatINR } from '../domain/money'
import { EventCard, type EventCardEvent } from './EventCard'

vi.mock('../domain/money', { spy: true })

const NOW = new Date('2026-06-15T12:00:00Z')
const STARTS_AT = '2026-12-31T20:00:00Z'
const AFTER_START = new Date('2027-01-01T00:00:00Z')

beforeAll(() => {
  vi.stubEnv('TZ', 'Asia/Tokyo')
})

afterAll(() => {
  vi.unstubAllEnvs()
})

function renderCard(overrides: Partial<EventCardEvent> = {}, now = NOW) {
  const event: EventCardEvent = {
    name: 'Monsoon Jazz Night',
    venue: 'Prithvi Theatre',
    category: 'Music',
    starts_at: STARTS_AT,
    ticket_price: '1500.00',
    seats_available: 120,
    ...overrides,
  }
  return render(<EventCard event={event} now={now} />)
}

describe('EventCard', () => {
  it('UI-187 shows the local date and time in a time element', () => {
    const { container } = renderCard()

    const time = container.querySelector('time')
    expect(time?.getAttribute('datetime')).toBe(STARTS_AT)
    for (const part of ['1', 'Jan', '2027', '05:00']) {
      expect(screen.queryByText(part)).not.toBeNull()
    }
  })

  it('UI-188 shows the name as a heading, with venue and category', () => {
    renderCard()

    expect(screen.queryByRole('heading', { name: 'Monsoon Jazz Night' })).not.toBeNull()
    expect(screen.queryByText('Prithvi Theatre')).not.toBeNull()
    expect(screen.queryByText('Music')).not.toBeNull()
  })

  it('UI-189 shows the ticket price in INR', () => {
    renderCard()

    expect(screen.queryByText('₹1,500.00')).not.toBeNull()
  })

  it('UI-189 takes the price text from formatINR, where the currency constant lives', () => {
    vi.mocked(formatINR).mockReturnValueOnce('price from formatINR')

    renderCard()

    expect(screen.queryByText('price from formatINR')).not.toBeNull()
    expect(formatINR).toHaveBeenLastCalledWith(150000)
  })

  it('UI-193 shows the seat count when 10 or more seats are left', () => {
    renderCard({ seats_available: 10 })

    expect(screen.queryByText('10 seats left')).not.toBeNull()
  })

  it('UI-190 says low stock in text and has no seat bar', () => {
    renderCard({ seats_available: 9 })

    expect(screen.queryByText('Only 9 left')).not.toBeNull()
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.queryByRole('meter')).toBeNull()
  })

  it('UI-191 says Sold out in text when no seats are left', () => {
    renderCard({ seats_available: 0 })

    expect(screen.queryByText('Sold out')).not.toBeNull()
  })

  it('UI-191 says Started once the event has started, whatever the seat count', () => {
    renderCard({ seats_available: 5 }, AFTER_START)

    expect(screen.queryByText('Started')).not.toBeNull()
    expect(screen.queryByText('Only 5 left')).toBeNull()
  })
})

describe('EventCard booking', () => {
  const event: EventCardEvent = {
    name: 'Monsoon Jazz Night',
    venue: 'Prithvi Theatre',
    category: 'Music',
    starts_at: STARTS_AT,
    ticket_price: '1500.00',
    seats_available: 5,
  }

  it('UI-16 disables Book, saying why, when sold out or started', () => {
    const { rerender } = render(<EventCard event={{ ...event, seats_available: 0 }} now={NOW} />)
    expect(screen.queryByRole('button', { name: 'Sold out' })).toBeDisabled()

    rerender(<EventCard event={event} now={AFTER_START} />)
    expect(screen.queryByRole('button', { name: 'Started' })).toBeDisabled()
  })

  it('UI-16 UI-228 offers an enabled Book button for a bookable event', () => {
    const onBook = vi.fn()
    render(<EventCard event={event} now={NOW} onBook={onBook} />)

    const book = screen.queryByRole('button', { name: 'Book' })
    expect(book).toBeEnabled()
    book?.click()
    expect(onBook).toHaveBeenCalledTimes(1)
  })
})
