import { validateFilters } from './filters'

describe('validateFilters', () => {
  it.each([
    [{ date_from: '2026-07-02', date_to: '2026-07-01' }, '"From" is after "To".'],
    [{ min_price: '100', max_price: '99.99' }, 'Minimum price is greater than maximum price.'],
  ])('UI-13 rejects the inverted range %o', (filters, message) => {
    expect(validateFilters(filters)).toBe(message)
  })

  it.each([
    {},
    { date_from: '2026-07-01' },
    { max_price: '50' },
    { date_from: '2026-07-01', date_to: '2026-07-01' },
    { min_price: '10.50', max_price: '10.5' },
    { min_price: '9', max_price: '10' },
  ])('UI-13 accepts the range %o', (filters) => {
    expect(validateFilters(filters)).toBeNull()
  })
})
