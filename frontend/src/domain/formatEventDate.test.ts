import { formatEventDate } from './formatEventDate'

beforeAll(() => {
  vi.stubEnv('TZ', 'Asia/Tokyo')
})

afterAll(() => {
  vi.unstubAllEnvs()
})

describe('formatEventDate', () => {
  it('UI-22 formats a UTC start in the local time zone, across a year boundary', () => {
    expect(formatEventDate('2026-12-31T20:00:00Z')).toEqual({ day: '1', month: 'Jan', year: '2027', time: '05:00' })
  })
})
