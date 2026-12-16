import createClient from 'openapi-fetch'

import type { components, paths } from './schema.gen'

export type ErrorEnvelope = components['schemas']['ErrorEnvelope']
type RefreshedUser = components['schemas']['CurrentUser']

/** What a refresh did: extended the session, found it gone (401), or failed otherwise (network, 429, 5xx). */
export type RefreshOutcome = 'refreshed' | 'ended' | 'failed'

export class ApiError extends Error {
  readonly status: number
  readonly envelope: ErrorEnvelope | undefined
  /** From `Retry-After` on 423 and 429 responses, when the server gives a number of seconds. */
  readonly retryAfterSeconds: number | undefined
  /** The request's ID (`requestId` in the error envelope, else `X-Request-ID`), to quote to support. */
  readonly requestId: string | undefined

  constructor(status: number, envelope?: ErrorEnvelope, retryAfterSeconds?: number, requestId?: string) {
    super(envelope?.message ?? `Request failed with status ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.envelope = envelope
    this.retryAfterSeconds = retryAfterSeconds
    this.requestId = envelope?.requestId || requestId || undefined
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
// Public endpoints authorised by a one-time token, not a session: they get no CSRF header.
const NO_CSRF_PATHS = new Set(['/api/v1/auth/password-link/inspect', '/api/v1/auth/password-link/complete'])

let csrf: CsrfConfig | undefined
let refreshing: Promise<RefreshOutcome> | undefined
const sessionEndedListeners = new Set<() => void>()
const refreshedListeners = new Set<(user: RefreshedUser) => void>()
const maintenanceListeners = new Set<(message: string) => void>()
const connectionListeners = new Set<() => void>()

const MAINTENANCE_CODE = 'MAINTENANCE'
// Gateway and availability failures: the server is restarting or unreachable (IIS answers 502).
const UNAVAILABLE_STATUSES = new Set([502, 503, 504])
// Ready, not just live: the server answers and so does its database.
const READY_PATH = '/api/v1/health/ready'

/** Use the CSRF cookie and header names the backend publishes in `/meta`. */
export function configureCsrf(config: CsrfConfig | undefined): void {
  csrf = config
}

/** Called whenever the server says the session is gone (any 401 except a failed sign-in). */
export function onSessionEnded(listener: () => void): () => void {
  sessionEndedListeners.add(listener)
  return () => sessionEndedListeners.delete(listener)
}

/**
 * Called after every successful refresh, automatic or explicit, with the current user the server
 * returned (including the session's new deadlines).
 */
export function onSessionRefreshed(listener: (user: RefreshedUser) => void): () => void {
  refreshedListeners.add(listener)
  return () => refreshedListeners.delete(listener)
}

/** Called when the server answers 503 `MAINTENANCE`; the message is the administrator's text. */
export function onMaintenance(listener: (message: string) => void): () => void {
  maintenanceListeners.add(listener)
  return () => maintenanceListeners.delete(listener)
}

/** Called on a network failure or a 502/503/504 that is not maintenance. Requests are not retried. */
export function onConnectionProblem(listener: () => void): () => void {
  connectionListeners.add(listener)
  return () => connectionListeners.delete(listener)
}

/** Whether the server and its database answer again; used to end an outage. Never throws. */
export async function isServerReady(): Promise<boolean> {
  try {
    return (await globalThis.fetch(new Request(`${apiOrigin()}${READY_PATH}`, { cache: 'no-store' }))).ok
  } catch {
    return false
  }
}

/** An outage rather than a fault: the network failed, or 502/503/504 other than maintenance. */
export function isOutage(error: unknown): boolean {
  if (error instanceof TypeError) return true
  return error instanceof ApiError && UNAVAILABLE_STATUSES.has(error.status) && error.envelope?.error.errorCode !== MAINTENANCE_CODE
}

async function reportAvailability(response: Response): Promise<void> {
  if (!UNAVAILABLE_STATUSES.has(response.status)) return
  const body: unknown = await response.clone().json().catch(() => undefined)
  if (isErrorEnvelope(body) && body.error.errorCode === MAINTENANCE_CODE) {
    maintenanceListeners.forEach((listener) => listener(body.message))
  } else {
    connectionListeners.forEach((listener) => listener())
  }
}

/** `fetch` that reports network failures (not cancellations) before passing them on. */
async function fetchReporting(request: Request): Promise<Response> {
  try {
    const response = await globalThis.fetch(request)
    await reportAvailability(response)
    return response
  } catch (error) {
    if (!request.signal.aborted) connectionListeners.forEach((listener) => listener())
    throw error
  }
}

function readCookie(name: string): string | undefined {
  const prefix = `${name}=`
  const entry = document.cookie.split('; ').find((cookie) => cookie.startsWith(prefix))
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : undefined
}

function withCsrf(request: Request): Request {
  if (!csrf || !UNSAFE_METHODS.has(request.method) || NO_CSRF_PATHS.has(new URL(request.url).pathname)) return request
  const token = readCookie(csrf.csrfCookie)
  if (token) request.headers.set(csrf.csrfHeader, token)
  return request
}

async function errorCodeOf(response: Response): Promise<string | undefined> {
  const body: unknown = await response.clone().json().catch(() => undefined)
  return isErrorEnvelope(body) ? body.error.errorCode : undefined
}

function isRefreshedUser(value: unknown): value is RefreshedUser {
  const session = (value as { session?: { idleExpiresAt?: unknown; expiresAt?: unknown } } | null)?.session
  return typeof (value as { id?: unknown } | null)?.id === 'number' && typeof session?.idleExpiresAt === 'string' && typeof session.expiresAt === 'string'
}

async function refreshOutcome(response: Response): Promise<RefreshOutcome> {
  if (!response.ok) return response.status === 401 ? 'ended' : 'failed'
  const body: unknown = await response.json().catch(() => undefined)
  const user = (body as { data?: unknown } | undefined)?.data
  if (isRefreshedUser(user)) refreshedListeners.forEach((listener) => listener(user))
  return 'refreshed'
}

/** One refresh at a time: concurrent expired requests and "Stay signed in" share it. */
function refreshSession(): Promise<RefreshOutcome> {
  refreshing ??= globalThis
    .fetch(withCsrf(new Request(`${apiOrigin()}${REFRESH_PATH}`, { method: 'POST' })))
    .then(refreshOutcome)
    .catch((): RefreshOutcome => 'failed')
    .finally(() => {
      refreshing = undefined
    })
  return refreshing
}

/**
 * Refresh the session now (e.g. "Stay signed in"), sharing any refresh already running. A 401
 * means the session is gone, so session-ended listeners are told; other failures are only returned.
 */
export async function extendSession(): Promise<RefreshOutcome> {
  const outcome = await refreshSession()
  if (outcome === 'ended') sessionEndedListeners.forEach((listener) => listener())
  return outcome
}

async function send(request: Request): Promise<Response> {
  const path = new URL(request.url).pathname
  const retry = request.clone()
  let response = await fetchReporting(withCsrf(request))
  if (response.status !== 401 || path === REFRESH_PATH || path === LOGIN_PATH || request.signal.aborted) {
    return response
  }

  const errorCode = await errorCodeOf(response)
  if (!request.signal.aborted && errorCode === 'ACCESS_TOKEN_EXPIRED' && (await refreshSession()) === 'refreshed') {
    response = await fetchReporting(withCsrf(retry))
  }
  if (response.status === 401 && !request.signal.aborted) {
    sessionEndedListeners.forEach((listener) => listener())
  }
  return response
}

type ApiResult<T> = {
  data?: { data: T; message: string }
  error?: unknown
  response: Response
}

function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  return typeof value === 'object' && value !== null && (value as { status?: unknown }).status === 'error'
}

/** Whole seconds from `Retry-After`; the HTTP-date form is not used by this backend. */
function retryAfter(response: Response): number | undefined {
  const value = response.headers.get('Retry-After')
  return value && /^\d+$/.test(value.trim()) ? Number(value) : undefined
}

function failure(response: Response, error: unknown): ApiError {
  const requestId = response.headers.get('X-Request-ID') ?? undefined
  return new ApiError(response.status, isErrorEnvelope(error) ? error : undefined, retryAfter(response), requestId)
}

/** Resolve a typed API call to its `data` payload, or throw ApiError with the error envelope. */
export async function unwrap<T>(call: Promise<ApiResult<T>>): Promise<T> {
  return (await unwrapWithMessage(call)).data
}

/** Like `unwrap`, also returning the envelope's user-facing `message` for success toasts. */
export async function unwrapWithMessage<T>(call: Promise<ApiResult<T>>): Promise<{ data: T; message: string }> {
  const { data, error, response } = await call
  if (data === undefined || !response.ok) throw failure(response, error)
  return { data: data.data, message: data.message }
}

/** Like `unwrap`, for endpoints whose payload is empty. */
export async function expectOk(call: Promise<{ error?: unknown; response: Response }>): Promise<void> {
  const { error, response } = await call
  if (!response.ok) throw failure(response, error)
}

/** For endpoints without a payload whose success `message` is shown to the user. */
export async function expectMessage(call: Promise<{ data?: { message: string }; error?: unknown; response: Response }>): Promise<string> {
  const { data, error, response } = await call
  if (data === undefined || !response.ok) throw failure(response, error)
  return data.message
}
