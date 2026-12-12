import { vi } from 'vitest'

/** Freezes `Date` at the given instant; timers keep running for user-event and React. */
export function freezeClockAt(isoInstant: string): Date {
  const now = new Date(isoInstant)
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(now)
  return now
}

export function restoreRealClock(): void {
  vi.useRealTimers()
}
