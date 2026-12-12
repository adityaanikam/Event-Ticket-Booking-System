import {
  errorResponse,
  jsonResponse,
  noContentResponse,
  onlyFetchCall,
  restoreFetch,
  stubFetch,
  textResponse,
  type FetchMock,
} from '../test/fetchMock'
import { ApiRequestError, request, setUnauthorizedHandler } from './client'
import { API_URL } from './config'

const EVENTS_PATH = '/api/events'
const TOKEN = 'header.payload.signature'

let fetchMock: FetchMock
let onUnauthorized: ReturnType<typeof vi.fn<() => void>>

beforeEach(() => {
  fetchMock = stubFetch()
  onUnauthorized = vi.fn<() => void>()
  setUnauthorizedHandler(onUnauthorized)
})

afterEach(() => {
  restoreFetch()
})

describe('request', () => {
  it('UI-115 calls fetch once at API_URL + path with the given method', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, []))

    await request(EVENTS_PATH, { method: 'GET' })

    const { url, init } = onlyFetchCall(fetchMock)
    expect(url).toBe(`${API_URL}${EVENTS_PATH}`)
    expect(init.method).toBe('GET')
  })

  it('UI-116 sends the body as JSON with a Content-Type header when there is a body', async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { id: 'b-1' }))
    const body = { tickets: 2 }

    await request('/api/events/e-1/bookings', { method: 'POST', body })

    const { init, headers } = onlyFetchCall(fetchMock)
    expect(init.body).toBe(JSON.stringify(body))
    expect(headers.get('Content-Type')).toBe('application/json')
  })

  it('UI-116 sends no body and no Content-Type header when there is no body', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, []))

    await request(EVENTS_PATH, { method: 'GET' })

    const { init, headers } = onlyFetchCall(fetchMock)
    expect(init.body).toBeUndefined()
    expect(headers.has('Content-Type')).toBe(false)
  })

  it('UI-117 sends Authorization: Bearer <token> when a token is given', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, []))

    await request('/api/bookings/me', { method: 'GET', token: TOKEN })

    const { headers } = onlyFetchCall(fetchMock)
    expect(headers.get('Authorization')).toBe(`Bearer ${TOKEN}`)
  })

  it('UI-117 sends no Authorization header when no token is given', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, []))

    await request(EVENTS_PATH, { method: 'GET' })

    const { headers } = onlyFetchCall(fetchMock)
    expect(headers.has('Authorization')).toBe(false)
  })

  it('UI-118 resolves a 2xx JSON response to the parsed value', async () => {
    const events = [{ id: 'e-1', title: 'Concert' }]
    fetchMock.mockResolvedValue(jsonResponse(200, events))

    await expect(request(EVENTS_PATH, { method: 'GET' })).resolves.toEqual(events)
  })

  it('UI-119 resolves a 204 response to undefined', async () => {
    fetchMock.mockResolvedValue(noContentResponse())

    await expect(request('/api/events/e-1', { method: 'DELETE', token: TOKEN })).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('UI-120 throws ApiRequestError with the code, message and status of an error body', async () => {
    fetchMock.mockResolvedValue(errorResponse(409, 'INSUFFICIENT_SEATS', 'Not enough seats are available.'))

    const result = request('/api/events/e-1/bookings', { method: 'POST', body: { tickets: 5 } })

    await expect(result).rejects.toBeInstanceOf(ApiRequestError)
    await expect(result).rejects.toMatchObject({
      failure: { kind: 'api', code: 'INSUFFICIENT_SEATS', message: 'Not enough seats are available.' },
      status: 409,
    })
  })

  it.each([
    ['a body without the error envelope', jsonResponse(400, { detail: 'Bad request' })],
    ['a body that is not JSON', textResponse(502, '<html>Bad Gateway</html>')],
    ['an error envelope without a message', jsonResponse(400, { error: { code: 'BAD_REQUEST' } })],
    ['an error envelope whose code is not a string', jsonResponse(400, { error: { code: 42, message: 'Bad.' } })],
  ])('UI-121 throws UNKNOWN_ERROR with no message for an error response with %s', async (_, response) => {
    fetchMock.mockResolvedValue(response)

    const error = await rejectionOf(request(EVENTS_PATH, { method: 'GET' }))

    expect(error).toBeInstanceOf(ApiRequestError)
    expect((error as ApiRequestError).failure).toStrictEqual({ kind: 'api', code: 'UNKNOWN_ERROR' })
    expect((error as ApiRequestError).status).toBe(response.status)
  })

  it('UI-122 throws UNKNOWN_ERROR with no message for a 2xx whose body is not valid JSON', async () => {
    fetchMock.mockResolvedValue(textResponse(200, 'not json'))

    const error = await rejectionOf(request(EVENTS_PATH, { method: 'GET' }))

    expect(error).toBeInstanceOf(ApiRequestError)
    expect((error as ApiRequestError).failure).toStrictEqual({ kind: 'api', code: 'UNKNOWN_ERROR' })
    expect((error as ApiRequestError).status).toBe(200)
  })

  it('UI-123 throws a network failure with status 0 when fetch itself rejects', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    const error = await rejectionOf(request(EVENTS_PATH, { method: 'GET' }))

    expect(error).toBeInstanceOf(ApiRequestError)
    expect((error as ApiRequestError).failure).toStrictEqual({ kind: 'network' })
    expect((error as ApiRequestError).status).toBe(0)
  })
})

describe('request and the unauthorized handler', () => {
  it('UI-124 a 401 UNAUTHORIZED calls the handler once and still throws (UI-09, UI-68)', async () => {
    fetchMock.mockResolvedValue(errorResponse(401, 'UNAUTHORIZED', 'A valid access token is required.'))

    const result = request('/api/bookings/me', { method: 'GET', token: TOKEN })

    await expect(result).rejects.toMatchObject({ failure: { kind: 'api', code: 'UNAUTHORIZED' }, status: 401 })
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it('UI-114 a 401 INVALID_CREDENTIALS throws without calling the handler', async () => {
    fetchMock.mockResolvedValue(errorResponse(401, 'INVALID_CREDENTIALS', 'Invalid email or password.'))

    const result = request('/api/auth/login', { method: 'POST', body: { email: 'a@b.co', password: 'wrong-pass' } })

    await expect(result).rejects.toMatchObject({ failure: { kind: 'api', code: 'INVALID_CREDENTIALS' }, status: 401 })
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it.each([
    [403, 'FORBIDDEN'],
    [403, 'UNAUTHORIZED'],
    [404, 'NOT_FOUND'],
    [405, 'METHOD_NOT_ALLOWED'],
    [409, 'EVENT_ALREADY_STARTED'],
    [422, 'VALIDATION_ERROR'],
    [500, 'INTERNAL_ERROR'],
  ])('UI-125 a %i %s throws without calling the handler', async (status, code) => {
    fetchMock.mockResolvedValue(errorResponse(status, code, 'Some message.'))

    const result = request(EVENTS_PATH, { method: 'GET', token: TOKEN })

    await expect(result).rejects.toMatchObject({ failure: { kind: 'api', code }, status })
    expect(onUnauthorized).not.toHaveBeenCalled()
  })
})

async function rejectionOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }
  return 'request resolved instead of rejecting'
}
