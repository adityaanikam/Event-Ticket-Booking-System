import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EventFilters, type SearchFilters } from './EventFilters'

function renderFilters() {
  const onSearch = vi.fn<(filters: SearchFilters) => void>()
  render(<EventFilters onSearch={onSearch} />)
  return { onSearch, user: userEvent.setup() }
}

function field(label: string): HTMLElement {
  const element = screen.queryByLabelText(label)
  expect(element, `field labelled "${label}"`).not.toBeNull()
  return element as HTMLElement
}

function button(name: string): HTMLElement {
  const element = screen.queryByRole('button', { name })
  expect(element, `button "${name}"`).not.toBeNull()
  return element as HTMLElement
}

describe('EventFilters', () => {
  it('UI-195 searches by trimmed name only on submit', async () => {
    const { onSearch, user } = renderFilters()

    await user.type(field('Search events'), '  jazz ')
    expect(field('Search events').getAttribute('type')).toBe('search')
    expect(onSearch).not.toHaveBeenCalled()

    await user.keyboard('{Enter}')
    expect(onSearch.mock.calls).toStrictEqual([[{ name: 'jazz' }]])

    await user.click(button('Search'))
    expect(onSearch.mock.calls).toStrictEqual([[{ name: 'jazz' }], [{ name: 'jazz' }]])
  })

  it('UI-12 sends every selected filter to search', async () => {
    const { onSearch, user } = renderFilters()

    await user.type(field('Search events'), 'jazz')
    await user.type(field('Venue'), 'Prithvi')
    await user.type(field('Category'), 'Music')
    await user.type(field('From'), '2027-01-01')
    await user.type(field('To'), '2027-01-31')
    await user.type(field('Minimum price'), '100.50')
    await user.type(field('Maximum price'), '2000')
    await user.click(button('Search'))

    expect(onSearch.mock.calls).toStrictEqual([
      [
        {
          name: 'jazz',
          venue: 'Prithvi',
          category: 'Music',
          date_from: '2027-01-01',
          date_to: '2027-01-31',
          min_price: '100.50',
          max_price: '2000',
        },
      ],
    ])
  })

  it('UI-196 leaves empty and blank filters out', async () => {
    const { onSearch, user } = renderFilters()

    await user.type(field('Search events'), '   ')
    await user.type(field('Venue'), 'Prithvi')
    await user.click(button('Search'))

    expect(onSearch.mock.calls).toStrictEqual([[{ venue: 'Prithvi' }]])
  })

  it('UI-197 says the date filters are UTC days', () => {
    renderFilters()

    const dates = screen.queryByRole('group', { name: /UTC days/ })

    expect(dates).not.toBeNull()
    expect(dates?.contains(field('From'))).toBe(true)
    expect(dates?.contains(field('To'))).toBe(true)
  })

  it('UI-14 clears the inputs and asks for the full list', async () => {
    const { onSearch, user } = renderFilters()

    await user.type(field('Search events'), 'jazz')
    await user.type(field('From'), '2027-01-01')
    await user.type(field('Maximum price'), '2000')
    await user.click(button('Clear'))

    expect((field('Search events') as HTMLInputElement).value).toBe('')
    expect((field('From') as HTMLInputElement).value).toBe('')
    expect((field('Maximum price') as HTMLInputElement).value).toBe('')
    expect(onSearch.mock.calls).toStrictEqual([[{}]])
  })

  it('UI-198 does not reload the page on submit', () => {
    renderFilters()

    const notPrevented = fireEvent.submit(button('Search').closest('form') as HTMLFormElement)

    expect(notPrevented).toBe(false)
  })

  it('UI-199 trims every filter, not only the name', async () => {
    const { onSearch, user } = renderFilters()

    await user.type(field('Venue'), '  Prithvi ')
    await user.type(field('Category'), ' Music  ')
    await user.click(button('Search'))

    expect(onSearch.mock.calls).toStrictEqual([[{ venue: 'Prithvi', category: 'Music' }]])
  })

  it('UI-200 uses date inputs for the dates and number inputs for the prices', () => {
    renderFilters()

    expect(field('From').getAttribute('type')).toBe('date')
    expect(field('To').getAttribute('type')).toBe('date')
    expect(field('Minimum price').getAttribute('type')).toBe('number')
    expect(field('Maximum price').getAttribute('type')).toBe('number')
  })

  it('UI-210 blocks every submit while a search is pending, but not Clear', async () => {
    const onSearch = vi.fn<(filters: SearchFilters) => void>()
    const user = userEvent.setup()
    render(<EventFilters onSearch={onSearch} pending />)

    expect(button('Search').hasAttribute('disabled')).toBe(true)
    await user.click(button('Search'))
    await user.type(field('Search events'), 'jazz{Enter}')
    fireEvent.submit(button('Search').closest('form') as HTMLFormElement)
    expect(onSearch).not.toHaveBeenCalled()

    await user.click(button('Clear'))
    expect(onSearch.mock.calls).toStrictEqual([[{}]])
  })
})

describe('EventFilters with an inverted range', () => {
  function alertText() {
    return screen.queryByRole('alert')?.textContent ?? null
  }

  it.each([
    { from: 'From', low: '2027-02-01', to: 'To', high: '2027-01-31', message: '"From" is after "To".' },
    {
      from: 'Minimum price',
      low: '200',
      to: 'Maximum price',
      high: '100',
      message: 'Minimum price is greater than maximum price.',
    },
  ])('UI-13 shows "$message" and does not search', async ({ from, low, to, high, message }) => {
    const { onSearch, user } = renderFilters()

    await user.type(field(from), low)
    await user.type(field(to), high)
    await user.click(button('Search'))

    expect(alertText()).toBe(message)
    expect(onSearch).not.toHaveBeenCalled()
  })

  async function submitInvertedPrices(user: ReturnType<typeof userEvent.setup>) {
    await user.type(field('Minimum price'), '200')
    await user.type(field('Maximum price'), '100')
    await user.click(button('Search'))
    expect(alertText()).toBe('Minimum price is greater than maximum price.')
  }

  it('UI-13 removes the message on Clear', async () => {
    const { user } = renderFilters()
    await submitInvertedPrices(user)

    await user.click(button('Clear'))

    expect(alertText()).toBeNull()
  })

  it('UI-13 removes the message once a valid range is searched', async () => {
    const { onSearch, user } = renderFilters()
    await submitInvertedPrices(user)

    await user.clear(field('Maximum price'))
    await user.type(field('Maximum price'), '300')
    await user.click(button('Search'))

    expect(alertText()).toBeNull()
    expect(onSearch.mock.calls).toStrictEqual([[{ min_price: '200', max_price: '300' }]])
  })
})
