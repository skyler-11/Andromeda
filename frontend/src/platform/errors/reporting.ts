import type { components } from '@/platform/api/schema.gen'

/**
 * Browser error reports to `POST /api/v1/client-errors` (CONTRACT.md §6.4), written to the server
 * log as `client_error` lines. Each report carries a reference the client chooses and sends as
 * `X-Request-ID`, which the server reuses as the line's request ID: the error page shows it, so a
 * user can quote it and an administrator finds the line in System health → Logs.
 */

export type ClientErrorKind = components['schemas']['ClientErrorReport']['kind']
type ClientErrorReport = components['schemas']['ClientErrorReport']

const ENDPOINT = '/api/v1/client-errors'
/** Reports per page load; the server rate-limits as well. */
export const MAX_REPORTS_PER_PAGE = 5
const MESSAGE_MAX = 500
const STACK_MAX = 4000
/** Browser noise rather than application errors, and cross-origin errors without details. */
const IGNORED = [/^ResizeObserver loop/, /^Script error\.?$/]

let appVersion: string | null = null
let sent = 0
let installed: (() => void) | null = null
// While a report is being sent, any error it causes is not reported again.
let reporting = false
// The reference of every distinct error already reported, so a repeat gets the same one.
const references = new Map<string, string>()

/** The app version from `/meta`, added to every report once known. */
export function setReportingAppVersion(version: string | null): void {
  appVersion = version
}

/** Forget what this page load reported (tests). */
export function resetErrorReporting(): void {
  sent = 0
  reporting = false
  appVersion = null
  references.clear()
}

function describe(error: unknown): { message: string; stack: string | null } {
  if (error instanceof Error) return { message: error.message || error.name, stack: error.stack ?? null }
  if (typeof error === 'string') return { message: error, stack: null }
  try {
    return { message: JSON.stringify(error) ?? String(error), stack: null }
  } catch {
    return { message: String(error), stack: null }
  }
}

/** A request ID the server accepts as-is (`[A-Za-z0-9._-]{1,64}`). */
function newReference(): string {
  const bytes = new Uint8Array(12)
  globalThis.crypto.getRandomValues(bytes)
  return `web-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`
}

/** The page path only: the query and fragment may hold search text or a one-time token. */
function currentPath(): string {
  return globalThis.location?.pathname || '/'
}

function send(report: ClientErrorReport, reference: string): void {
  reporting = true
  try {
    // Plain fetch, not the API client: no session refresh, no reconnecting banner, no CSRF (the
    // route is public). keepalive lets the report finish while the page unloads.
    const request = new Request(`${globalThis.location.origin}${ENDPOINT}`, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', 'X-Request-ID': reference },
      body: JSON.stringify(report),
    })
    void Promise.resolve(globalThis.fetch(request)).catch(() => undefined)
  } catch {
    // The reporter must never report itself, or fail the page it is reporting on.
  } finally {
    reporting = false
  }
}

/**
 * What makes two reports the same: their kind, message and the top frame of the stack. Deeper
 * frames differ when the framework retries a failed render, which is still the same error.
 */
function identity(kind: ClientErrorKind, message: string, stack: string | null): string {
  const top = (stack ?? '').split('\n').find((line) => line.trim().startsWith('at ') || line.includes('@')) ?? ''
  return `${kind}\n${message}\n${top.trim()}`
}

/**
 * Report one error; returns its reference, or undefined when it is not reported (ignored, over
 * the cap, or raised while reporting). Identical errors are reported once and share a reference.
 */
export function reportClientError(kind: ClientErrorKind, error: unknown): string | undefined {
  if (reporting) return undefined
  const { message, stack } = describe(error)
  if (!message || IGNORED.some((pattern) => pattern.test(message))) return undefined
  const key = identity(kind, message, stack)
  const known = references.get(key)
  if (known) return known
  if (sent >= MAX_REPORTS_PER_PAGE) return undefined
  sent += 1
  const reference = newReference()
  references.set(key, reference)
  send(
    {
      kind,
      message: message.slice(0, MESSAGE_MAX),
      path: currentPath(),
      stack: stack ? stack.slice(0, STACK_MAX) : null,
      appVersion,
    },
    reference,
  )
  return reference
}

/** Listen for uncaught errors and unhandled promise rejections; returns the function that stops it. */
export function installErrorReporting(target: Window = window): () => void {
  installed?.()
  const onError = (event: ErrorEvent) => void reportClientError('error', event.error ?? event.message)
  const onRejection = (event: PromiseRejectionEvent) => void reportClientError('unhandledrejection', event.reason)
  target.addEventListener('error', onError)
  target.addEventListener('unhandledrejection', onRejection)
  const uninstall = () => {
    target.removeEventListener('error', onError)
    target.removeEventListener('unhandledrejection', onRejection)
    if (installed === uninstall) installed = null
  }
  installed = uninstall
  return uninstall
}
