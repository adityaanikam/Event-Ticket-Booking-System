import { freezeClockAt, restoreRealClock } from '../test/clock'
import { seatsLabel, ticketState, type TicketStateEvent } from './ticketState'

const NOW_ISO = '2026-06-15T12:00:00Z'
const ONE_HOUR_LATER_ISO = '2026-06-15T13:00:00Z'
const ONE_HOUR_EARLIER_ISO = '2026-06-15T11:00:00Z'

function upcomingEvent(seatsAvailable: number): TicketStateEvent {
  return { starts_at: ONE_HOUR_LATER_ISO, seats_available: seatsAvailable }
}

describe('ticketState', () => {
  let now: Date

  beforeEach(() => {
    now = freezeClockAt(NOW_ISO)
  })

  afterEach(restoreRealClock)

  it('UI-54 an event that started earlier is started even with seats left', () => {
    const event = { starts_at: ONE_HOUR_EARLIER_ISO, seats_available: 50 }

    expect(ticketState(event, now)).toBe('started')
  })

  it('UI-54 a started event with zero seats is started, not sold out', () => {
    const event = { starts_at: ONE_HOUR_EARLIER_ISO, seats_available: 0 }

    expect(ticketState(event, now)).toBe('started')
  })

  it('UI-54 an event starting exactly now is started', () => {
    const event = { starts_at: NOW_ISO, seats_available: 50 }

    expect(ticketState(event, now)).toBe('started')
  })

  it('UI-55 an upcoming event with zero seats is sold out', () => {
    expect(ticketState(upcomingEvent(0), now)).toBe('sold_out')
  })

  it('UI-56 an upcoming event with 1 seat is low stock', () => {
    expect(ticketState(upcomingEvent(1), now)).toBe('low_stock')
  })

  it('UI-56 an upcoming event with 9 seats is low stock', () => {
    expect(ticketState(upcomingEvent(9), now)).toBe('low_stock')
  })

  it('UI-57 an upcoming event with 10 seats is available', () => {
    expect(ticketState(upcomingEvent(10), now)).toBe('available')
  })

  it('UI-57 an upcoming event with 11 seats is available', () => {
    expect(ticketState(upcomingEvent(11), now)).toBe('available')
  })
})

describe('seatsLabel', () => {
  it('UI-96 zero seats reads "0 seats left"', () => {
    expect(seatsLabel(0)).toBe('0 seats left')
  })

  it('UI-97 one seat reads "Only 1 left"', () => {
    expect(seatsLabel(1)).toBe('Only 1 left')
  })

  it('UI-97 nine seats reads "Only 9 left"', () => {
    expect(seatsLabel(9)).toBe('Only 9 left')
  })

  it('UI-98 ten seats reads "10 seats left"', () => {
    expect(seatsLabel(10)).toBe('10 seats left')
  })

  it('UI-98 eleven seats reads "11 seats left"', () => {
    expect(seatsLabel(11)).toBe('11 seats left')
  })
})
