import { onCLS, onFCP, onINP, onLCP, onTTFB, type Metric } from 'web-vitals'

import type { components } from '@/platform/api/schema.gen'

/**
 * Web Vitals from real browsers to `POST /api/v1/client-metrics` (CONTRACT.md §6.6), shown in
 * System health → Performance. Each metric is attributed to the **route pattern** it was last
 * updated on (`/requests/:id`, never `/requests/42`), so IDs never leave the browser; the server
 * normalises again. Values are sent in batches of at most 20 when the page is hidden (tab switch,
 * close, navigation away), with `sendBeacon` so the request survives the page. It never throws and
 * is off in tests unless `force` is set.
 */

type VitalReport = components['schemas']['VitalReport']

const ENDPOINT = '/api/v1/client-metrics'
/** The server accepts 1–20 items per request. */
export const MAX_BATCH = 20
const MAX_VALUE = 600_000
const MAX_PAGE = 200

// The latest value of each metric since the last send. CLS and INP are values for the whole page
// lifetime, so a later change replaces the earlier one rather than adding a second report.
const pending = new Map<VitalReport['name'], VitalReport>()
let routePattern: string | null = null
let installed = false

/** Set by the router whenever the route changes: the matched pattern, e.g. `/admin/users`. */
export function setVitalsRoute(pattern: string | null): void {
  routePattern = pattern
}

/**
 * The pattern of the matched routes, joined: `['/', 'requests/:id']` gives `/requests/:id`.
 * Index routes (no path) add nothing; a catch-all stays `*`.
 */
export function routePatternOf(paths: readonly (string | undefined)[]): string {
  const joined = `/${paths.filter((path): path is string => Boolean(path)).join('/')}`.replace(/\/{2,}/g, '/')
  return joined.length > 1 ? joined.replace(/\/$/, '') : joined
}

/** Before the router reports (startup), the plain path: never the query or fragment. */
function currentPage(): string {
  return (routePattern ?? globalThis.location?.pathname ?? '/').slice(0, MAX_PAGE) || '/'
}

function record(metric: Pick<Metric, 'name' | 'value'>): void {
  try {
    if (!Number.isFinite(metric.value)) return
    const value = Math.min(Math.max(metric.value, 0), MAX_VALUE)
    pending.set(metric.name, { name: metric.name, value, page: currentPage() })
  } catch {
    // Measuring must never break the page.
  }
}

function send(items: VitalReport[]): void {
  const body = JSON.stringify({ items })
  const url = `${globalThis.location.origin}${ENDPOINT}`
  try {
    if (typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }))) return
  } catch {
    // Fall through to fetch.
  }
  try {
    // Plain fetch, not the API client: public route, no session refresh, no reconnecting banner.
    const request = globalThis.fetch(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body })
    void Promise.resolve(request).catch(() => undefined)
  } catch {
    // Nothing more to try; the next page load reports again.
  }
}

/** Send what has been measured, in batches of at most 20. */
export function flushVitals(): void {
  try {
    const items = [...pending.values()]
    pending.clear()
    for (let start = 0; start < items.length; start += MAX_BATCH) send(items.slice(start, start + MAX_BATCH))
  } catch {
    // Measuring must never break the page.
  }
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'hidden') flushVitals()
}

/**
 * Start measuring (once per page load). The listeners go on `window` in the bubbling phase, after
 * web-vitals' own capturing ones, so the final CLS, INP and LCP values are queued before sending.
 */
export function installWebVitals({ force = false }: { force?: boolean } = {}): void {
  if (installed || (import.meta.env.MODE === 'test' && !force)) return
  try {
    // Every change is recorded with the route it happened on; only the latest is sent.
    const options = { reportAllChanges: true }
    onLCP(record, options)
    onINP(record, options)
    onCLS(record, options)
    onFCP(record, options)
    onTTFB(record, options)
    globalThis.addEventListener('visibilitychange', onVisibilityChange)
    globalThis.addEventListener('pagehide', flushVitals)
    installed = true
  } catch {
    // A browser without PerformanceObserver: nothing to measure.
  }
}

/** Whether measuring is on (tests). */
export function webVitalsInstalled(): boolean {
  return installed
}

/** Forget queued values, the route and the listeners (tests). */
export function resetWebVitals(): void {
  pending.clear()
  routePattern = null
  globalThis.removeEventListener('visibilitychange', onVisibilityChange)
  globalThis.removeEventListener('pagehide', flushVitals)
  installed = false
}

/** Queue one value as web-vitals would report it (tests). */
export const recordVital = record
