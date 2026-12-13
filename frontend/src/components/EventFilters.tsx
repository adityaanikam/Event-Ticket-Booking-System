import { useState, type SubmitEvent } from 'react'
import { validateFilters } from '../domain/filters'
import { formStyles } from './formStyles'

export type SearchFilters = {
  name?: string
  venue?: string
  category?: string
  date_from?: string
  date_to?: string
  min_price?: string
  max_price?: string
}

type EventFiltersProps = {
  onSearch: (filters: SearchFilters) => void
  pending?: boolean
}

type FieldProps = {
  label: string
  name: keyof SearchFilters
  type?: 'text' | 'search' | 'date' | 'number'
}

function Field({ label, name, type = 'text' }: FieldProps) {
  return (
    <label className={formStyles.field}>
      {label}
      <input
        className={type === 'date' || type === 'number' ? `${formStyles.input} font-mono` : formStyles.input}
        name={name}
        type={type}
        step={type === 'number' ? '0.01' : undefined}
      />
    </label>
  )
}

function filledFilters(form: HTMLFormElement): SearchFilters {
  const filled = [...new FormData(form)]
    .map(([name, value]) => [name, typeof value === 'string' ? value.trim() : ''])
    .filter(([, value]) => value !== '')
  return Object.fromEntries(filled) as SearchFilters
}

export function EventFilters({ onSearch, pending = false }: EventFiltersProps) {
  const [rangeError, setRangeError] = useState<string | null>(null)

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    // A submit event can be fired even while the button is disabled.
    if (pending) {
      return
    }
    const filters = filledFilters(event.currentTarget)
    const error = validateFilters(filters)
    setRangeError(error)
    if (error === null) {
      onSearch(filters)
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4">
      <form
        className="grid gap-4 rounded-lg border border-grey bg-paper p-4 sm:grid-cols-2 sm:p-6"
        onSubmit={handleSubmit}
        onReset={() => {
          setRangeError(null)
          onSearch({})
        }}
      >
        <div className="sm:col-span-2">
          <Field label="Search events" name="name" type="search" />
        </div>
        <Field label="Venue" name="venue" />
        <Field label="Category" name="category" />
        <fieldset className="grid min-w-0 gap-4 sm:col-span-2 sm:grid-cols-2">
          <legend className="mb-1 font-medium">Dates (UTC days)</legend>
          <Field label="From" name="date_from" type="date" />
          <Field label="To" name="date_to" type="date" />
        </fieldset>
        <Field label="Minimum price" name="min_price" type="number" />
        <Field label="Maximum price" name="max_price" type="number" />
        {rangeError !== null && (
          <p role="alert" className={`${formStyles.notice} sm:col-span-2`}>
            {rangeError}
          </p>
        )}
        <div className="flex gap-3 sm:col-span-2">
          <button className={formStyles.button} type="submit" disabled={pending}>
            Search
          </button>
          <button className="rounded border border-grey bg-paper px-4 py-2 font-medium text-ink" type="reset">
            Clear
          </button>
        </div>
      </form>
    </div>
  )
}
