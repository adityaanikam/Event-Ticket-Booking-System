import { formatINR, toCents, totalCents } from './money'

describe('toCents', () => {
  it.each([
    ['1500.00', 150000],
    ['0.10', 10],
    ['0.01', 1],
    ['0.00', 0],
    ['99999999.99', 9999999999],
  ])('UI-90 converts %s to %i cents', (price, cents) => {
    expect(toCents(price)).toBe(cents)
  })

  it.each(['10', '10.5', '1,500.00', '', 'abc', '-1.00'])('UI-91 rejects the malformed price "%s"', (price) => {
    expect(() => toCents(price)).toThrow()
  })
})

describe('totalCents', () => {
  it('UI-92 multiplies the unit price by the ticket count in integer cents', () => {
    expect(totalCents(1999, 3)).toBe(5997)
  })

  it.each([0, -1, 1.5, Number.NaN])('UI-93 rejects %s tickets', (tickets) => {
    expect(() => totalCents(1999, tickets)).toThrow()
  })
})

describe('formatINR', () => {
  it.each([
    [150000, '₹1,500.00'],
    [5, '₹0.05'],
    [0, '₹0.00'],
  ])('UI-94 formats %i cents as %s', (cents, formatted) => {
    expect(formatINR(cents)).toBe(formatted)
  })

  it.each([
    [123456700, '₹12,34,567.00'],
    [9999999999, '₹9,99,99,999.99'],
  ])('UI-95 groups %i cents the Indian way as %s', (cents, formatted) => {
    expect(formatINR(cents)).toBe(formatted)
  })
})
