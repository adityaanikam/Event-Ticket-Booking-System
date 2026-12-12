import type { ApiFailure } from '../domain/errors'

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

export function setUnauthorizedHandler(_handler: () => void): void {}

export function request<T>(_path: string, _options: RequestOptions): Promise<T> {
  return Promise.resolve(undefined as T)
}
