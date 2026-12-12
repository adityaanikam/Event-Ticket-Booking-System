import { freezeClockAt, restoreRealClock } from '../test/clock'
import { canBook, type BookableEvent } from './booking'

const NOW_ISO = '2026-06-15T12:00:00Z'
const ONE_HOUR_LATER_ISO = '2026-06-15T13:00:00Z'
const ONE_HOUR_EARLIER_ISO = '2026-06-15T11:00:00Z'

function upcomingEvent(seatsAvailable: number): BookableEvent {
  return { starts_at: ONE_HOUR_LATER_ISO, seats_available: seatsAvailable }
}

describe('canBook', () => {
  let now: Date

  beforeEach(() => {
    now = freezeClockAt(NOW_ISO)
  })

  afterEach(restoreRealClock)

  it('UI-79 an event starting exactly now cannot be booked', () => {
    const event = { starts_at: NOW_ISO, seats_available: 50 }

    expect(canBook(event, 1, now)).toEqual({ ok: false, reason: 'EVENT_STARTED' })
  })

  it('UI-79 an event that started earlier cannot be booked even with seats left', () => {
    const event = { starts_at: ONE_HOUR_EARLIER_ISO, seats_available: 50 }

    expect(canBook(event, 1, now)).toEqual({ ok: false, reason: 'EVENT_STARTED' })
  })

  it('UI-80 an upcoming event with zero seats is sold out', () => {
    expect(canBook(upcomingEvent(0), 1, now)).toEqual({ ok: false, reason: 'SOLD_OUT' })
  })

  it('UI-58 quantity 0 is an invalid quantity', () => {
    expect(canBook(upcomingEvent(5), 0, now)).toEqual({ ok: false, reason: 'INVALID_QUANTITY' })
  })

  it('UI-58 a negative quantity is an invalid quantity', () => {
    expect(canBook(upcomingEvent(5), -1, now)).toEqual({ ok: false, reason: 'INVALID_QUANTITY' })
  })

  it('UI-58 a fractional quantity is an invalid quantity', () => {
    expect(canBook(upcomingEvent(5), 1.5, now)).toEqual({ ok: false, reason: 'INVALID_QUANTITY' })
  })

  it('UI-58 more tickets than seats left is an invalid quantity', () => {
    expect(canBook(upcomingEvent(5), 6, now)).toEqual({ ok: false, reason: 'INVALID_QUANTITY' })
  })

  it('UI-58 booking exactly the seats left is allowed', () => {
    expect(canBook(upcomingEvent(5), 5, now)).toEqual({ ok: true })
  })

  it('UI-58 a whole quantity within the seats left is allowed', () => {
    expect(canBook(upcomingEvent(5), 2, now)).toEqual({ ok: true })
  })
})
