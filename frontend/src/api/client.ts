import type { ApiFailure } from '../domain/errors'
import { API_URL } from './config'

const NETWORK_FAILURE_STATUS = 0
const NO_CONTENT = 204
const UNAUTHORIZED = 401
const UNKNOWN_ERROR: ApiFailure = { kind: 'api', code: 'UNKNOWN_ERROR' }

export class ApiRequestError extends Error {
  readonly failure: ApiFailure
  readonly status: number

  constructor(failure: ApiFailure, status: number) {
    super(failure.kind === 'api' ? failure.code : 'NETWORK_ERROR')
    this.name = 'ApiRequestError'
    this.failure = failure
    this.status = status
  }
}

export type RequestOptions = {
  method: string
  body?: unknown
  token?: string
}

let onUnauthorized: () => void = () => undefined

export function setUnauthorizedHandler(handler: () => void): void {
  onUnauthorized = handler
}

export async function request<T>(path: string, options: RequestOptions): Promise<T> {
  const response = await send(path, options)

  if (!response.ok) {
    const failure = failureFrom(parseJson(await response.text()))
    if (response.status === UNAUTHORIZED && failure.kind === 'api' && failure.code === 'UNAUTHORIZED') {
      onUnauthorized()
    }
    throw new ApiRequestError(failure, response.status)
  }

  if (response.status === NO_CONTENT) {
    return undefined as T
  }
  const parsed = parseJson(await response.text())
  if (!parsed.ok) {
    throw new ApiRequestError(UNKNOWN_ERROR, response.status)
  }
  return parsed.value as T
}

async function send(path: string, { method, body, token }: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = {}
  const init: RequestInit = { method, headers }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  if (token !== undefined) {
    headers.Authorization = `Bearer ${token}`
  }

  try {
    return await fetch(`${API_URL}${path}`, init)
  } catch {
    throw new ApiRequestError({ kind: 'network' }, NETWORK_FAILURE_STATUS)
  }
}

type Parsed = { ok: true; value: unknown } | { ok: false }

function parseJson(text: string): Parsed {
  try {
    return { ok: true, value: JSON.parse(text) as unknown }
  } catch {
    return { ok: false }
  }
}

function failureFrom(parsed: Parsed): ApiFailure {
  if (!parsed.ok || !isRecord(parsed.value) || !isRecord(parsed.value.error)) {
    return UNKNOWN_ERROR
  }
  const { code, message } = parsed.value.error
  if (typeof code !== 'string' || typeof message !== 'string') {
    return UNKNOWN_ERROR
  }
  return { kind: 'api', code, message }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
