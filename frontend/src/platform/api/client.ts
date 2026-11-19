import createClient from 'openapi-fetch'

import type { components, paths } from './schema.gen'

export type ErrorEnvelope = components['schemas']['ErrorEnvelope']

export class ApiError extends Error {
  readonly status: number
  readonly envelope: ErrorEnvelope | undefined

  constructor(status: number, envelope?: ErrorEnvelope) {
    super(envelope?.message ?? `Request failed with status ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.envelope = envelope
  }

  get errorCode(): string | undefined {
    return this.envelope?.error.errorCode
  }
}

// Same-origin API: Vite proxies /api in development; the reverse proxy does it in production.
// fetch is resolved per call so tests can stub it.
export const api = createClient<paths>({
  baseUrl: globalThis.location?.origin ?? '',
  fetch: (request) => globalThis.fetch(request),
})

type ApiResult<T> = {
  data?: { data: T }
  error?: unknown
  response: Response
}

function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  return typeof value === 'object' && value !== null && (value as { status?: unknown }).status === 'error'
}

/** Resolve a typed API call to its `data` payload, or throw ApiError with the error envelope. */
export async function unwrap<T>(call: Promise<ApiResult<T>>): Promise<T> {
  const { data, error, response } = await call
  if (data === undefined || !response.ok) {
    throw new ApiError(response.status, isErrorEnvelope(error) ? error : undefined)
  }
  return data.data
}
