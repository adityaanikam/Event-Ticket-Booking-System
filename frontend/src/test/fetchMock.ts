import { vi, type Mock } from 'vitest'

export type FetchMock = Mock<typeof fetch>

/** Replaces the global `fetch`; pair with `restoreFetch` in `afterEach`. */
export function stubFetch(): FetchMock {
  const fetchMock = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

export function restoreFetch(): void {
  vi.unstubAllGlobals()
}

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export function textResponse(status: number, text: string): Response {
  return new Response(text, { status, headers: { 'Content-Type': 'text/plain' } })
}

export function noContentResponse(): Response {
  return new Response(null, { status: 204 })
}

export function errorResponse(status: number, code: string, message: string): Response {
  return jsonResponse(status, { error: { code, message } })
}

/** The `RequestInit` passed to the only `fetch` call, with its headers normalised. */
export function onlyFetchCall(fetchMock: FetchMock): { url: string; init: RequestInit; headers: Headers } {
  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [input = '', init = {}] = fetchMock.mock.calls[0] ?? []
  const url = input instanceof Request ? input.url : input.toString()
  return { url, init, headers: new Headers(init.headers) }
}
