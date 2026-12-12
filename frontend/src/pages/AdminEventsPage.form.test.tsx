import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { API_URL } from '../api/config'
import { SESSION_TOKEN_KEY } from '../auth/session'
import { errorResponse, jsonResponse, restoreFetch, stubFetch, type FetchMock } from '../test/fetchMock'
import { buildToken } from '../test/token'
import { AdminEventsPage } from './AdminEventsPage'

const EVENTS_URL = `${API_URL}/api/events`
const ONE_HOUR_SECONDS = 3600
const TOKEN = buildToken({
  sub: '6f1c2d3e-0000-4000-8000-000000000001',
  role: 'admin',
  exp: Math.floor(Date.now() / 1000) + ONE_HOUR_SECONDS,
})
// Built from local parts, so the expectations hold in any time zone.
const STARTS_LOCAL = '2099-03-15T18:30'
const STARTS_INSTANT = new Date(2099, 2, 15, 18, 30)

function anEvent(name: string) {
  return {
    id: `id-${name}`,
    event_code: `CODE-${name}`,
    name,
    venue: `${name} Hall`,
    category: 'concert',
    starts_at: STARTS_INSTANT.toISOString(),
    ticket_price: '1500.00',
    seats_available: 120,
  }
}

function listOf(...names: string[]): Response {
  return jsonResponse(200, names.map(anEvent))
}

/** The method, URL, headers and parsed body of every request that was not a GET. */
function writes(fetchMock: FetchMock) {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method !== 'GET')
    .map(([input, init]) => ({
      method: init?.method,
      url: input,
      headers: new Headers(init?.headers),
      body: JSON.parse(init?.body as string) as Record<string, unknown>,
    }))
}

function field(dialog: HTMLElement, label: string): HTMLInputElement {
  return within(dialog).getByLabelText(label)
}

function save(dialog: HTMLElement): HTMLElement {
  return within(dialog).getByRole('button', { name: 'Save' })
}

async function openCreateForm(): Promise<HTMLElement> {
  await userEvent.click(screen.getByRole('button', { name: 'Create event' }))
  return screen.getByRole('dialog', { name: 'Create event' })
}

async function fillIn(dialog: HTMLElement) {
  const typed = {
    Code: '  JAZZ-1 ',
    Name: ' Jazz Night ',
    Venue: ' Prithvi Theatre ',
    Category: ' concert ',
    Price: '1500',
    Seats: '120',
  }
  for (const [label, value] of Object.entries(typed)) {
    await userEvent.type(field(dialog, label), value)
  }
  fireEvent.change(field(dialog, 'Starts'), { target: { value: STARTS_LOCAL } })
}

let fetchMock: FetchMock

beforeEach(() => {
  sessionStorage.setItem(SESSION_TOKEN_KEY, TOKEN)
  fetchMock = stubFetch()
})

afterEach(() => {
  restoreFetch()
  sessionStorage.clear()
})

describe('AdminEventsPage forms', () => {
  it('UI-41 UI-70 UI-251 UI-252 creates a valid event and reloads the list', async () => {
    let finishReload: (response: Response) => void = () => undefined
    fetchMock
      .mockResolvedValueOnce(listOf('Opera'))
      .mockResolvedValueOnce(jsonResponse(201, anEvent('Jazz Night')))
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          finishReload = resolve
        }),
      )
    render(<AdminEventsPage />)
    await screen.findByRole('table', { name: 'Events' })
    const dialog = await openCreateForm()

    await userEvent.click(save(dialog))

    for (const label of ['Code', 'Name', 'Venue', 'Category', 'Starts', 'Price', 'Seats']) {
      expect(field(dialog, label)).toHaveAttribute('aria-invalid', 'true')
      expect(field(dialog, label)).toHaveAccessibleDescription()
    }
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await fillIn(dialog)
    await userEvent.click(save(dialog))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(3)
    })
    const [post] = writes(fetchMock)
    expect([post?.method, post?.url]).toEqual(['POST', EVENTS_URL])
    expect(post?.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
    expect(post?.headers.get('Content-Type')).toBe('application/json')
    expect(post?.body).toEqual({
      event_code: 'JAZZ-1',
      name: 'Jazz Night',
      venue: 'Prithvi Theatre',
      category: 'concert',
      starts_at: expect.stringMatching(/Z$/) as string,
      ticket_price: '1500.00',
      seats_available: 120,
    })
    expect(Date.parse(post?.body.starts_at as string)).toBe(STARTS_INSTANT.getTime())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('table', { name: 'Events' })).toHaveTextContent('Opera')

    await act(async () => {
      finishReload(listOf('Opera', 'Jazz Night'))
      await Promise.resolve()
    })

    await waitFor(() => {
      expect(screen.getByRole('table', { name: 'Events' })).toHaveTextContent('Jazz Night')
    })
  })

  it('UI-43 UI-71 UI-247 UI-251 edits a listed event and shows the new values', async () => {
    fetchMock
      .mockResolvedValueOnce(listOf('Jazz'))
      .mockResolvedValueOnce(jsonResponse(200, anEvent('Blues')))
      .mockResolvedValueOnce(listOf('Blues'))
    render(<AdminEventsPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Edit Jazz' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit event' })

    const filled = ['Code', 'Name', 'Venue', 'Category', 'Starts', 'Price'].map((label) => field(dialog, label).value)
    expect(filled).toEqual(['CODE-Jazz', 'Jazz', 'Jazz Hall', 'concert', STARTS_LOCAL, '1500.00'])
    expect(within(dialog).queryByLabelText('Seats')).toBeNull()

    await userEvent.clear(field(dialog, 'Name'))
    await userEvent.type(field(dialog, 'Name'), 'Blues')
    await userEvent.click(save(dialog))

    await waitFor(() => {
      expect(screen.getByRole('table', { name: 'Events' })).toHaveTextContent('Blues')
    })
    const [put] = writes(fetchMock)
    expect([put?.method, put?.url]).toEqual(['PUT', `${EVENTS_URL}/id-Jazz`])
    expect(put?.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
    expect(put?.body).toEqual({
      event_code: 'CODE-Jazz',
      name: 'Blues',
      venue: 'Jazz Hall',
      category: 'concert',
      starts_at: expect.stringMatching(/Z$/) as string,
      ticket_price: '1500.00',
    })
    expect(Date.parse(put?.body.starts_at as string)).toBe(STARTS_INSTANT.getTime())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('UI-42 UI-253 keeps the form open with its values when saving fails', async () => {
    fetchMock
      .mockResolvedValueOnce(listOf())
      .mockResolvedValueOnce(errorResponse(409, 'EVENT_CODE_TAKEN', 'That event code is already in use'))
      .mockResolvedValueOnce(errorResponse(422, 'EVENT_IN_PAST', 'The start time must be in the future'))
    render(<AdminEventsPage />)
    const dialog = await openCreateForm()
    await fillIn(dialog)

    await userEvent.click(save(dialog))

    await waitFor(() => {
      expect(field(dialog, 'Code')).toHaveAccessibleDescription('That event code is already in use')
    })
    expect(field(dialog, 'Code')).toHaveAttribute('aria-invalid', 'true')

    await userEvent.click(save(dialog))

    expect(await within(dialog).findByText('The start time must be in the future')).toHaveAttribute('role', 'alert')
    expect(field(dialog, 'Code')).not.toHaveAttribute('aria-invalid')
    expect(field(dialog, 'Name').value).toBe(' Jazz Night ')
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('UI-46 a double click on Save sends one request', async () => {
    fetchMock.mockResolvedValueOnce(listOf()).mockReturnValue(new Promise<Response>(() => undefined))
    render(<AdminEventsPage />)
    const dialog = await openCreateForm()
    await fillIn(dialog)

    await userEvent.dblClick(save(dialog))

    expect(writes(fetchMock)).toHaveLength(1)
    expect(save(dialog)).toBeDisabled()
  })

  it('UI-46 a submit fired on the form while saving sends nothing more', async () => {
    fetchMock.mockResolvedValueOnce(listOf()).mockReturnValue(new Promise<Response>(() => undefined))
    render(<AdminEventsPage />)
    const dialog = await openCreateForm()
    await fillIn(dialog)
    await userEvent.click(save(dialog))

    fireEvent.submit(field(dialog, 'Code'))

    expect(writes(fetchMock)).toHaveLength(1)
  })

  it('UI-247 fills the form with the chosen event and suggests categories', async () => {
    fetchMock.mockResolvedValue(listOf('Opera', 'Jazz'))
    render(<AdminEventsPage />)

    await userEvent.click(await screen.findByRole('button', { name: 'Edit Jazz' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit event' })

    expect(field(dialog, 'Name').value).toBe('Jazz')
    const list = document.getElementById(field(dialog, 'Category').getAttribute('list') ?? '')
    const suggestions = [...(list?.querySelectorAll('option') ?? [])].map((option) => option.value)
    expect(suggestions).toEqual(['concert', 'conference', 'sports', 'theatre'])
  })

  it('UI-253 drops the previous failure message on the next save', async () => {
    fetchMock
      .mockResolvedValueOnce(listOf())
      .mockResolvedValueOnce(errorResponse(422, 'EVENT_IN_PAST', 'The start time must be in the future'))
      .mockResolvedValueOnce(errorResponse(409, 'EVENT_CODE_TAKEN', 'That event code is already in use'))
    render(<AdminEventsPage />)
    const dialog = await openCreateForm()
    await fillIn(dialog)
    await userEvent.click(save(dialog))
    await within(dialog).findByRole('alert')

    await userEvent.click(save(dialog))

    await waitFor(() => {
      expect(field(dialog, 'Code')).toHaveAttribute('aria-invalid', 'true')
    })
    expect(within(dialog).queryByRole('alert')).toBeNull()
  })

  it('UI-254 a save that finishes late leaves a newer form open', async () => {
    let finishSave: (response: Response) => void = () => undefined
    fetchMock
      .mockResolvedValueOnce(listOf('Opera'))
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          finishSave = resolve
        }),
      )
      .mockResolvedValue(listOf('Opera', 'Jazz Night'))
    render(<AdminEventsPage />)
    await screen.findByRole('table', { name: 'Events' })
    const first = await openCreateForm()
    await fillIn(first)
    await userEvent.click(save(first))
    await userEvent.click(within(first).getByRole('button', { name: 'Close' }))
    await userEvent.click(screen.getByRole('button', { name: 'Edit Opera' }))

    await act(async () => {
      finishSave(jsonResponse(201, anEvent('Jazz Night')))
      await Promise.resolve()
    })

    await waitFor(() => {
      expect(screen.getByRole('table', { hidden: true })).toHaveTextContent('Jazz Night')
    })
    expect(screen.getByRole('dialog', { name: 'Edit event' })).toBeInTheDocument()
  })
})
