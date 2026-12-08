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
const apiOrigin = () => globalThis.location?.origin ?? ''

export const api = createClient<paths>({
  baseUrl: apiOrigin(),
  fetch: (request) => send(request),
})

type CsrfConfig = { csrfCookie: string; csrfHeader: string }

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const REFRESH_PATH = '/api/v1/auth/refresh'
const LOGIN_PATH = '/api/v1/auth/login'

let csrf: CsrfConfig | undefined
let refreshing: Promise<boolean> | undefined
const sessionEndedListeners = new Set<() => void>()

/** Use the CSRF cookie and header names the backend publishes in `/meta`. */
export function configureCsrf(config: CsrfConfig | undefined): void {
  csrf = config
}

/** Called whenever the server says the session is gone (any 401 except a failed sign-in). */
export function onSessionEnded(listener: () => void): () => void {
  sessionEndedListeners.add(listener)
  return () => sessionEndedListeners.delete(listener)
}

function readCookie(name: string): string | undefined {
  const prefix = `${name}=`
  const entry = document.cookie.split('; ').find((cookie) => cookie.startsWith(prefix))
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : undefined
}

function withCsrf(request: Request): Request {
  if (!csrf || !UNSAFE_METHODS.has(request.method)) return request
  const token = readCookie(csrf.csrfCookie)
  if (token) request.headers.set(csrf.csrfHeader, token)
  return request
}

async function errorCodeOf(response: Response): Promise<string | undefined> {
  const body: unknown = await response.clone().json().catch(() => undefined)
  return isErrorEnvelope(body) ? body.error.errorCode : undefined
}

/** One refresh at a time: concurrent expired requests share it. */
function refreshSession(): Promise<boolean> {
  refreshing ??= globalThis
    .fetch(withCsrf(new Request(`${apiOrigin()}${REFRESH_PATH}`, { method: 'POST' })))
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = undefined
    })
  return refreshing
}

async function send(request: Request): Promise<Response> {
  const path = new URL(request.url).pathname
  const retry = request.clone()
  let response = await globalThis.fetch(withCsrf(request))
  if (response.status !== 401 || path === REFRESH_PATH || path === LOGIN_PATH || request.signal.aborted) {
    return response
  }

  const errorCode = await errorCodeOf(response)
  if (!request.signal.aborted && errorCode === 'ACCESS_TOKEN_EXPIRED' && (await refreshSession())) {
    response = await globalThis.fetch(withCsrf(retry))
  }
  if (response.status === 401 && !request.signal.aborted) {
    sessionEndedListeners.forEach((listener) => listener())
  }
  return response
}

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

/** Like `unwrap`, for endpoints whose payload is empty. */
export async function expectOk(call: Promise<{ error?: unknown; response: Response }>): Promise<void> {
  const { error, response } = await call
  if (!response.ok) throw new ApiError(response.status, isErrorEnvelope(error) ? error : undefined)
}
