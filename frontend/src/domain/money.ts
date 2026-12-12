export const CURRENCY_SYMBOL = '₹'

const PRICE_PATTERN = /^\d+\.\d{2}$/
const PAISE_PER_RUPEE = 100
const indianGrouping = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })

export function toCents(price: string): number {
  if (!PRICE_PATTERN.test(price)) {
    throw new RangeError(`Not a 2-decimal price: "${price}"`)
  }
  const digitsWithoutDot = price.replace('.', '')
  return Number.parseInt(digitsWithoutDot, 10)
}

export function totalCents(unitCents: number, tickets: number): number {
  if (!Number.isInteger(tickets) || tickets < 1) {
    throw new RangeError(`Tickets must be a whole number of at least 1, got ${String(tickets)}`)
  }
  return unitCents * tickets
}

export function formatINR(cents: number): string {
  const paise = cents % PAISE_PER_RUPEE
  const rupees = (cents - paise) / PAISE_PER_RUPEE
  return `${CURRENCY_SYMBOL}${indianGrouping.format(rupees)}.${String(paise).padStart(2, '0')}`
}
