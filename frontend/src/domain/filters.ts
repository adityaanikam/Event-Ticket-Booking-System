export type FilterRanges = {
  date_from?: string
  date_to?: string
  min_price?: string
  max_price?: string
}

/** The message for an inverted range (D-16), or null when the filters can be searched. */
export function validateFilters(filters: FilterRanges): string | null {
  const { date_from, date_to, min_price, max_price } = filters
  // YYYY-MM-DD sorts as text.
  if (date_from && date_to && date_from > date_to) {
    return '"From" is after "To".'
  }
  if (min_price && max_price && Number(min_price) > Number(max_price)) {
    return 'Minimum price is greater than maximum price.'
  }
  return null
}
