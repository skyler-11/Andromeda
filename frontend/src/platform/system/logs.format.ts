import type { Tone } from '@/platform/ui'

import type { LogEntry, LogFilters, LogLevel } from './system.api'

export const LOG_LEVELS: readonly LogLevel[] = ['debug', 'info', 'warning', 'error', 'critical']
export const LOG_LIMITS = [50, 100, 200, 500] as const
export const DEFAULT_LOG_FILTERS = { level: 'info' as LogLevel, search: '', requestId: '', limit: 200 }

/** Colour with purpose: only warnings and errors are coloured. */
export const LEVEL_TONES: Record<string, Tone> = { warning: 'warning', error: 'danger', critical: 'danger' }

// Fields worth a glance in the table; everything else is one click away.
const SUMMARY_KEYS = ['message', 'kind', 'path', 'error', 'exc_type', 'reason', 'username', 'user_id', 'job', 'name']

/** A one-line summary of a log line's key fields, e.g. "GET /api/v1/meta 200 · 3.1 ms". */
export function summarize(entry: LogEntry): string {
  const fields = entry.fields
  if (fields.method && fields.route) {
    const request = [fields.method, fields.route, fields.status].filter(Boolean).join(' ')
    return fields.duration_ms ? `${request} · ${fields.duration_ms} ms` : request
  }
  return SUMMARY_KEYS.filter((key) => fields[key])
    .slice(0, 3)
    .map((key) => `${key}=${(fields[key] ?? '').split('\n')[0]}`)
    .join(' · ')
}

/** Multi-line values (tracebacks, stacks) are shown in a scrollable monospace block. */
export function isBlock(value: string): boolean {
  return value.includes('\n')
}

/**
 * The tail's filters applied in the browser, for lines from the live stream (which filters by level
 * only). Search looks at every value of the line, like the server's search over the raw line.
 */
export function matchesFilters(entry: LogEntry, filters: Pick<LogFilters, 'level' | 'search' | 'requestId'>): boolean {
  const rank = LOG_LEVELS.indexOf(entry.level as LogLevel)
  if (rank !== -1 && rank < LOG_LEVELS.indexOf(filters.level)) return false
  if (filters.requestId && entry.requestId !== filters.requestId) return false
  if (!filters.search) return true
  const needle = filters.search.toLowerCase()
  return [entry.event, entry.level, entry.logger, entry.requestId, entry.timestamp, ...Object.entries(entry.fields).flat()].some((value) =>
    value?.toLowerCase().includes(needle),
  )
}

/** Local time of a log line, to the second. */
export function logTime(timestamp: string | null): string | null {
  if (!timestamp) return null
  const date = new Date(timestamp)
  return Number.isNaN(date.getTime()) ? timestamp : date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}
