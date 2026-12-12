import { freezeClockAt, restoreRealClock } from './clock'

describe('test runner', () => {
  afterEach(restoreRealClock)

  it('runs with a fixed Asia/Kolkata timezone and a fixable clock', () => {
    freezeClockAt('2026-01-01T00:00:00Z')

    expect(new Date().getTimezoneOffset()).toBe(-330)
    expect(new Date().toISOString()).toBe('2026-01-01T00:00:00.000Z')
  })
})
