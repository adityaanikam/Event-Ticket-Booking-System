import { eventFieldErrors, seatsToAddError, toEventBody, toLocalStartsAt, toUtcStartsAt, type EventFields } from './eventForm'

const VALID: EventFields = {
  event_code: 'JAZZ-1',
  name: 'Jazz Night',
  venue: 'Prithvi Theatre',
  category: 'concert',
  starts_at: '2099-03-15T18:30',
  ticket_price: '1500.00',
  seats_available: '120',
}

function wrongFields(overrides: Partial<EventFields>): string[] {
  return Object.keys(eventFieldErrors({ ...VALID, ...overrides })).sort()
}

describe('event form rules', () => {
  it('UI-248 UI-249 eventFieldErrors applies the text, price, seat and start limits', () => {
    // Limits count code points after trimming, so 20 emoji still fit in a code.
    const atTheLimits: EventFields = {
      event_code: ` ${'😀'.repeat(20)} `,
      name: 'n'.repeat(200),
      venue: 'v'.repeat(200),
      category: 'c'.repeat(50),
      starts_at: VALID.starts_at,
      ticket_price: '99999999.99',
      seats_available: '100000',
    }
    expect(wrongFields(atTheLimits)).toEqual([])
    expect(wrongFields({ ticket_price: '0', seats_available: '0' })).toEqual([])

    const everyField = Object.keys(VALID).sort()
    const blank = { event_code: ' ', name: ' ', venue: ' ', category: ' ' }
    expect(wrongFields({ ...blank, starts_at: '', ticket_price: '', seats_available: '' })).toEqual(everyField)
    expect(
      wrongFields({
        event_code: 'c'.repeat(21),
        name: 'n'.repeat(201),
        venue: 'v'.repeat(201),
        category: 'c'.repeat(51),
        ticket_price: '100000000',
        seats_available: '100001',
      }),
    ).toEqual(['category', 'event_code', 'name', 'seats_available', 'ticket_price', 'venue'])
    for (const ticket_price of ['-1', '1.234', 'free']) {
      expect(wrongFields({ ticket_price })).toEqual(['ticket_price'])
    }
    for (const seats_available of ['-1', '1.5', 'many']) {
      expect(wrongFields({ seats_available })).toEqual(['seats_available'])
    }
  })

  it('UI-249 UI-251 a price with one decimal is valid and sent with two', () => {
    expect(wrongFields({ ticket_price: '19.5' })).toEqual([])
    expect(toEventBody({ ...VALID, ticket_price: '19.5' }).ticket_price).toBe('19.50')
  })

  it('UI-250 startsAt converts between local input and UTC', () => {
    const localInstant = new Date(2099, 2, 15, 18, 30)

    const sent = toUtcStartsAt('2099-03-15T18:30')

    expect(sent).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/)
    expect(Date.parse(sent)).toBe(localInstant.getTime())
    expect(toLocalStartsAt(localInstant.toISOString())).toBe('2099-03-15T18:30')
  })
})

describe('seats to add', () => {
  it('UI-255 seatsToAddError accepts 1 to 10000', () => {
    for (const valid of ['1', '10000']) {
      expect(seatsToAddError(valid), valid).toBeUndefined()
    }
    for (const invalid of ['', '0', '-1', '1.5', '10001', 'ten', '1e3']) {
      expect(seatsToAddError(invalid), `"${invalid}"`).toEqual(expect.any(String))
    }
  })
})
