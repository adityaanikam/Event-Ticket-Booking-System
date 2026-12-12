import { filterBookings, type BookingStatus } from './booking'

const NOW = new Date('2027-06-15T12:00:00Z')

function aBooking(id: string, status: BookingStatus, startsAt: string) {
  return { id, status, event: { starts_at: startsAt } }
}

const upcoming = aBooking('upcoming', 'confirmed', '2027-07-20T18:30:00Z')
const dropped = aBooking('dropped', 'cancelled', '2027-07-20T18:30:00Z')
const startingNow = aBooking('starting-now', 'confirmed', '2027-06-15T12:00:00Z')
const missed = aBooking('missed', 'cancelled', '2027-05-10T14:00:00Z')

const BOOKINGS = [upcoming, dropped, startingNow, missed]

describe('filterBookings', () => {
  it('UI-62 all keeps every booking in the order given', () => {
    expect(filterBookings(BOOKINGS, 'all', NOW)).toStrictEqual(BOOKINGS)
  })

  it('UI-63 confirmed is confirmed and upcoming', () => {
    expect(filterBookings(BOOKINGS, 'confirmed', NOW)).toStrictEqual([upcoming])
  })

  it('UI-64 cancelled keeps every cancelled booking', () => {
    expect(filterBookings(BOOKINGS, 'cancelled', NOW)).toStrictEqual([dropped, missed])
  })

  it('UI-65 past is started events, whatever the status', () => {
    expect(filterBookings(BOOKINGS, 'past', NOW)).toStrictEqual([startingNow, missed])
  })
})
