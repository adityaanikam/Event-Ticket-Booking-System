import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { API_URL } from '../api/config'
import { SESSION_TOKEN_KEY } from '../auth/session'
import {
  errorResponse,
  jsonResponse,
  noContentResponse,
  restoreFetch,
  stubFetch,
  type FetchMock,
} from '../test/fetchMock'
import { buildToken } from '../test/token'
import { AdminEventsPage } from './AdminEventsPage'

const EVENTS_URL = `${API_URL}/api/events`
const ONE_HOUR_SECONDS = 3600
const TOKEN = buildToken({
  sub: '6f1c2d3e-0000-4000-8000-000000000001',
  role: 'admin',
  exp: Math.floor(Date.now() / 1000) + ONE_HOUR_SECONDS,
})

function anEvent(name: string, seats = 120) {
  return {
    id: `id-${name}`,
    event_code: `CODE-${name}`,
    name,
    venue: `${name} Hall`,
    category: 'concert',
    starts_at: '2099-12-31T20:00:00Z',
    ticket_price: '1500.00',
    seats_available: seats,
  }
}

function listOf(...events: ReturnType<typeof anEvent>[]): Response {
  return jsonResponse(200, events)
}

function pendingResponse() {
  let resolve: (response: Response) => void = () => undefined
  const promise = new Promise<Response>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

async function answer(pending: ReturnType<typeof pendingResponse>, response: Response) {
  await act(async () => {
    pending.resolve(response)
    await Promise.resolve()
  })
}

/** Name and seats of every listed event, read even while a dialog makes the page inert. */
function listed(): (string | null | undefined)[][] {
  const table = screen.getByRole('table', { name: 'Events', hidden: true })
  return within(table)
    .getAllByRole('row', { hidden: true })
    .slice(1)
    .map((row) => {
      const cells = within(row).getAllByRole('cell', { hidden: true })
      return [cells[1]?.textContent, cells[6]?.textContent]
    })
}

function writes(fetchMock: FetchMock) {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method !== 'GET')
    .map(([input, init]) => ({
      method: init?.method,
      url: input,
      headers: new Headers(init?.headers),
      body: init?.body,
    }))
}

async function openDialog(rowButton: string, title: string): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole('button', { name: rowButton }))
  return screen.getByRole('dialog', { name: title })
}

function button(dialog: HTMLElement, name: string): HTMLElement {
  return within(dialog).getByRole('button', { name })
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

describe('AdminEventsPage actions', () => {
  it('UI-45 UI-72 UI-256 UI-257 adds seats and shows the new count', async () => {
    const reload = pendingResponse()
    fetchMock
      .mockResolvedValueOnce(listOf(anEvent('Jazz'), anEvent('Opera')))
      .mockResolvedValueOnce(jsonResponse(200, anEvent('Jazz', 150)))
      .mockReturnValueOnce(reload.promise)
    render(<AdminEventsPage />)
    const dialog = await openDialog('Add seats to Jazz', 'Add seats')

    await userEvent.click(button(dialog, 'Add seats'))

    expect(within(dialog).getByLabelText('Seats to add')).toHaveAttribute('aria-invalid', 'true')
    expect(within(dialog).getByLabelText('Seats to add')).toHaveAccessibleDescription()
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await userEvent.type(within(dialog).getByLabelText('Seats to add'), '30')
    await userEvent.click(button(dialog, 'Add seats'))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(3)
    })
    const [post] = writes(fetchMock)
    expect([post?.method, post?.url]).toEqual(['POST', `${EVENTS_URL}/id-Jazz/add-seats`])
    expect(post?.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
    expect(JSON.parse(post?.body as string)).toEqual({ seats: 30 })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(listed()).toEqual([['Jazz', '150'], ['Opera', '120']])

    await answer(reload, listOf(anEvent('Jazz', 149), anEvent('Opera')))

    await waitFor(() => {
      expect(listed()).toEqual([['Jazz', '149'], ['Opera', '120']])
    })
  })

  it('UI-44 UI-73 UI-256 UI-257 deletes only after confirmation and removes the row', async () => {
    const reload = pendingResponse()
    fetchMock
      .mockResolvedValueOnce(listOf(anEvent('Jazz'), anEvent('Opera')))
      .mockResolvedValueOnce(noContentResponse())
      .mockReturnValueOnce(reload.promise)
    render(<AdminEventsPage />)
    const first = await openDialog('Delete Jazz', 'Delete event')
    expect(first).toHaveTextContent('Jazz')

    await userEvent.click(button(first, 'Close'))

    expect(fetchMock).toHaveBeenCalledTimes(1)

    const dialog = await openDialog('Delete Jazz', 'Delete event')
    await userEvent.click(button(dialog, 'Delete'))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(3)
    })
    const [remove] = writes(fetchMock)
    expect([remove?.method, remove?.url]).toEqual(['DELETE', `${EVENTS_URL}/id-Jazz`])
    expect(remove?.headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(listed()).toEqual([['Opera', '120']])

    await answer(reload, listOf(anEvent('Opera')))

    expect(listed()).toEqual([['Opera', '120']])
  })

  it('UI-74 UI-258 says why an event with bookings cannot be deleted', async () => {
    fetchMock
      .mockResolvedValueOnce(listOf(anEvent('Jazz')))
      .mockResolvedValueOnce(errorResponse(409, 'EVENT_HAS_BOOKINGS', 'The event has bookings and cannot be deleted.'))
      .mockResolvedValueOnce(listOf(anEvent('Jazz', 118)))
    render(<AdminEventsPage />)
    const dialog = await openDialog('Delete Jazz', 'Delete event')

    await userEvent.click(button(dialog, 'Delete'))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'The event has bookings and cannot be deleted.',
    )
    await waitFor(() => {
      expect(listed()).toEqual([['Jazz', '118']])
    })
    expect(screen.getByRole('dialog', { name: 'Delete event' })).toBeInTheDocument()
  })

  it('UI-258 keeps the add seats dialog open and reloads when it fails', async () => {
    fetchMock
      .mockResolvedValueOnce(listOf(anEvent('Jazz')))
      .mockResolvedValueOnce(errorResponse(409, 'EVENT_ALREADY_STARTED', 'Event started'))
      .mockResolvedValueOnce(listOf())
    render(<AdminEventsPage />)
    const dialog = await openDialog('Add seats to Jazz', 'Add seats')
    await userEvent.type(within(dialog).getByLabelText('Seats to add'), '5')

    await userEvent.click(button(dialog, 'Add seats'))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This event has already started.')
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(3)
    })
    // The event has left the list, but the message must not vanish with it.
    expect(await screen.findByText('No upcoming events')).toBeInTheDocument()
    expect(within(screen.getByRole('dialog', { name: 'Add seats' })).getByRole('alert')).toBeInTheDocument()
  })

  it('UI-46 UI-259 sends one request while one is in flight, also after reopening', async () => {
    fetchMock
      .mockResolvedValueOnce(listOf(anEvent('Jazz')))
      .mockReturnValue(new Promise<Response>(() => undefined))
    render(<AdminEventsPage />)
    const adding = await openDialog('Add seats to Jazz', 'Add seats')
    await userEvent.type(within(adding).getByLabelText('Seats to add'), '5')

    await userEvent.dblClick(button(adding, 'Add seats'))

    expect(button(adding, 'Add seats')).toBeDisabled()
    await userEvent.click(button(adding, 'Close'))
    const addingAgain = await openDialog('Add seats to Jazz', 'Add seats')
    expect(button(addingAgain, 'Add seats')).toBeDisabled()
    await userEvent.click(button(addingAgain, 'Close'))

    const deleting = await openDialog('Delete Jazz', 'Delete event')
    await userEvent.dblClick(button(deleting, 'Delete'))

    expect(button(deleting, 'Delete')).toBeDisabled()
    await userEvent.click(button(deleting, 'Close'))
    expect(button(await openDialog('Delete Jazz', 'Delete event'), 'Delete')).toBeDisabled()
    expect(writes(fetchMock).map(({ method }) => method)).toEqual(['POST', 'DELETE'])
  })

  it('UI-259 a submit fired on the form in flight sends nothing, even after another dialog was used', async () => {
    fetchMock
      .mockResolvedValueOnce(listOf(anEvent('Jazz')))
      .mockReturnValue(new Promise<Response>(() => undefined))
    render(<AdminEventsPage />)
    const adding = await openDialog('Add seats to Jazz', 'Add seats')
    await userEvent.type(within(adding).getByLabelText('Seats to add'), '5')
    await userEvent.click(button(adding, 'Add seats'))
    await userEvent.click(button(adding, 'Close'))
    await userEvent.click(button(await openDialog('Delete Jazz', 'Delete event'), 'Close'))

    const again = await openDialog('Add seats to Jazz', 'Add seats')
    await userEvent.type(within(again).getByLabelText('Seats to add'), '5')
    fireEvent.submit(within(again).getByLabelText('Seats to add'))

    expect(button(again, 'Add seats')).toBeDisabled()
    expect(writes(fetchMock)).toHaveLength(1)
  })

  it('UI-258 UI-259 a failed request can be tried again, without the old message', async () => {
    fetchMock
      .mockResolvedValueOnce(listOf(anEvent('Jazz')))
      .mockResolvedValueOnce(errorResponse(409, 'EVENT_HAS_BOOKINGS', 'The event has bookings and cannot be deleted.'))
      .mockResolvedValueOnce(listOf(anEvent('Jazz')))
      .mockReturnValue(new Promise<Response>(() => undefined))
    render(<AdminEventsPage />)
    const dialog = await openDialog('Delete Jazz', 'Delete event')
    await userEvent.click(button(dialog, 'Delete'))
    await within(dialog).findByRole('alert')
    expect(button(dialog, 'Delete')).toBeEnabled()

    await userEvent.click(button(dialog, 'Delete'))

    expect(within(dialog).queryByRole('alert')).toBeNull()
    expect(writes(fetchMock)).toHaveLength(2)
  })

  it('UI-260 closing a dialog clears its failure message', async () => {
    fetchMock
      .mockResolvedValueOnce(listOf(anEvent('Jazz')))
      .mockResolvedValueOnce(errorResponse(409, 'EVENT_HAS_BOOKINGS', 'The event has bookings and cannot be deleted.'))
      .mockResolvedValue(listOf(anEvent('Jazz')))
    render(<AdminEventsPage />)
    const dialog = await openDialog('Delete Jazz', 'Delete event')
    await userEvent.click(button(dialog, 'Delete'))
    await within(dialog).findByRole('alert')

    await userEvent.click(button(dialog, 'Close'))
    const again = await openDialog('Delete Jazz', 'Delete event')

    expect(within(again).queryByRole('alert')).toBeNull()
  })

  it('UI-256 each dialog acts on the event of its own row', async () => {
    fetchMock
      .mockResolvedValueOnce(listOf(anEvent('Jazz'), anEvent('Opera')))
      .mockReturnValue(new Promise<Response>(() => undefined))
    render(<AdminEventsPage />)
    await userEvent.click(button(await openDialog('Delete Jazz', 'Delete event'), 'Close'))

    const dialog = await openDialog('Delete Opera', 'Delete event')
    expect(dialog).toHaveTextContent('Opera')
    await userEvent.click(button(dialog, 'Delete'))

    expect(writes(fetchMock).map(({ url }) => url)).toEqual([`${EVENTS_URL}/id-Opera`])
  })

  it('UI-257 a late success leaves a newer dialog open', async () => {
    const removal = pendingResponse()
    fetchMock
      .mockResolvedValueOnce(listOf(anEvent('Jazz'), anEvent('Opera')))
      .mockReturnValueOnce(removal.promise)
      .mockResolvedValue(listOf(anEvent('Opera')))
    render(<AdminEventsPage />)
    const first = await openDialog('Delete Jazz', 'Delete event')
    await userEvent.click(button(first, 'Delete'))
    await userEvent.click(button(first, 'Close'))
    await openDialog('Delete Opera', 'Delete event')

    await answer(removal, noContentResponse())

    await waitFor(() => {
      expect(listed()).toEqual([['Opera', '120']])
    })
    expect(screen.getByRole('dialog', { name: 'Delete event' })).toHaveTextContent('Opera')
  })

  it('UI-262 has a level-1 heading "Manage events" in every state', async () => {
    const title = () => screen.queryByRole('heading', { level: 1, name: 'Manage events' })

    fetchMock.mockResolvedValueOnce(listOf())
    const empty = render(<AdminEventsPage />)
    expect(title(), 'while loading').not.toBeNull()
    await screen.findByText('No upcoming events')
    expect(title(), 'when empty').not.toBeNull()
    empty.unmount()

    fetchMock.mockResolvedValueOnce(errorResponse(500, 'INTERNAL_ERROR', 'Internal server error'))
    const failed = render(<AdminEventsPage />)
    await screen.findByRole('alert')
    expect(title(), 'after a failure').not.toBeNull()
    failed.unmount()

    fetchMock.mockResolvedValueOnce(listOf(anEvent('Jazz')))
    render(<AdminEventsPage />)
    await screen.findByRole('table', { name: 'Events' })
    expect(title(), 'with events').not.toBeNull()
  })

  it('UI-265 moves focus to the page heading after a delete', async () => {
    fetchMock
      .mockResolvedValueOnce(listOf(anEvent('Jazz'), anEvent('Opera')))
      .mockResolvedValueOnce(noContentResponse())
      .mockResolvedValueOnce(listOf(anEvent('Opera')))
    render(<AdminEventsPage />)
    const dialog = await openDialog('Delete Jazz', 'Delete event')

    await userEvent.click(button(dialog, 'Delete'))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    expect(document.activeElement?.tagName).toBe('H1')
    expect(document.activeElement).toHaveTextContent('Manage events')
  })

  it('UI-268 a late delete does not steal focus from another control', async () => {
    const removal = pendingResponse()
    fetchMock
      .mockResolvedValueOnce(listOf(anEvent('Jazz'), anEvent('Opera')))
      .mockReturnValueOnce(removal.promise)
      .mockResolvedValueOnce(listOf(anEvent('Opera')))
    render(<AdminEventsPage />)
    const dialog = await openDialog('Delete Jazz', 'Delete event')
    await userEvent.click(button(dialog, 'Delete'))
    await userEvent.click(button(dialog, 'Close'))
    const elsewhere = screen.getByRole('button', { name: 'Delete Opera' })
    act(() => {
      elsewhere.focus()
    })

    await answer(removal, noContentResponse())

    await waitFor(() => {
      expect(listed()).toHaveLength(1)
    })
    expect(elsewhere).toHaveFocus()
  })
})
