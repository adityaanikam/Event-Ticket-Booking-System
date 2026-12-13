export type FilterRanges = {
  date_from?: string
  date_to?: string
  min_price?: string
  max_price?: string
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- stub
export function validateFilters(_filters: FilterRanges): string | null {
  return null
}
