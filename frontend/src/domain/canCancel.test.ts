import { freezeClockAt, restoreRealClock } from '../test/clock'
import { canCancel, type BookingStatus, type CancellableBooking } from './booking'

const NOW_ISO = '2026-06-15T12:00:00Z'
const ONE_HOUR_LATER_ISO = '2026-06-15T13:00:00Z'
const ONE_HOUR_EARLIER_ISO = '2026-06-15T11:00:00Z'

function booking(status: BookingStatus, eventStartsAt: string): CancellableBooking {
  return { status, event: { starts_at: eventStartsAt } }
}

describe('canCancel', () => {
  let now: Date

  beforeEach(() => {
    now = freezeClockAt(NOW_ISO)
  })

  afterEach(restoreRealClock)

  it('UI-81 a confirmed booking for an upcoming event can be cancelled', () => {
    expect(canCancel(booking('confirmed', ONE_HOUR_LATER_ISO), now)).toBe(true)
  })

  it('UI-82 a confirmed booking for an event that already started cannot be cancelled', () => {
    expect(canCancel(booking('confirmed', ONE_HOUR_EARLIER_ISO), now)).toBe(false)
  })

  it('UI-82 a confirmed booking for an event starting exactly now cannot be cancelled', () => {
    expect(canCancel(booking('confirmed', NOW_ISO), now)).toBe(false)
  })

  it('UI-82 a cancelled booking for an event that already started cannot be cancelled', () => {
    expect(canCancel(booking('cancelled', ONE_HOUR_EARLIER_ISO), now)).toBe(false)
  })

  it('UI-83 a cancelled booking for an upcoming event cannot be cancelled again', () => {
    expect(canCancel(booking('cancelled', ONE_HOUR_LATER_ISO), now)).toBe(false)
  })
})
