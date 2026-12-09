import type { Tint } from '@/platform/ui'

import { MONITORING_TEXT } from './monitoring.messages'
import type { OpsAlert, Signals, Vital } from './system.api'
import { formatMs } from './system.format'

/** "Dependency down: Mail server"; the subject is left out when it only repeats the rule. */
export function alertName(alert: Pick<OpsAlert, 'rule' | 'subject'>): string {
  const rule = MONITORING_TEXT.alerts.rules[alert.rule] ?? alert.rule
  return alert.subject && alert.subject !== alert.rule ? `${rule}: ${alert.subject}` : rule
}

export type ApdexRating = 'good' | 'fair' | 'poor'

/**
 * The same limits as the backend's `apdex` alert rule (CONTRACT.md §6.5): 0.85 or lower raises a
 * warning and 0.70 or lower a critical alert, so "Good" here never coexists with an Apdex alert.
 */
export const APDEX_FAIR = 0.85
export const APDEX_POOR = 0.7

export function apdexRating(apdex: number): ApdexRating {
  if (apdex <= APDEX_POOR) return 'poor'
  if (apdex <= APDEX_FAIR) return 'fair'
  return 'good'
}

export const APDEX_TINTS: Record<ApdexRating, Tint> = { good: 'success', fair: 'warning', poor: 'danger' }

/** The error-rate alert limits (5 min): 1% warning, 5% critical. */
const ERROR_RATE_WARNING = 0.01
const ERROR_RATE_CRITICAL = 0.05

export function errorRateTint(rate: number): Tint | undefined {
  if (rate >= ERROR_RATE_CRITICAL) return 'danger'
  if (rate >= ERROR_RATE_WARNING) return 'warning'
  return undefined
}

export const NO_VALUE = '–'

/** "12.4" requests per minute; whole numbers above 100. */
export function formatPerMinute(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: value >= 100 ? 0 : 1 })
}

/** A 0–1 ratio as a percentage: "0.42%", "3.1%", "12%". */
export function formatRatio(ratio: number): string {
  const percent = ratio * 100
  const digits = percent === 0 ? 0 : percent < 1 ? 2 : percent < 10 ? 1 : 0
  return `${percent.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: digits })}%`
}

export function formatApdex(apdex: number | null): string {
  return apdex === null ? NO_VALUE : apdex.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function formatLatency(ms: number | null): string {
  return ms === null ? NO_VALUE : formatMs(ms)
}

/** Whether a window had any traffic; without it, rates and percentiles mean nothing. */
export function hasTraffic(signals: Signals): boolean {
  return signals.requests > 0
}

/** p75 of a Web Vital: CLS is a unitless score (3 decimals); the others are milliseconds. */
export function formatVital(name: string, value: number): string {
  if (name === 'CLS') return value.toLocaleString(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })
  return formatMs(value)
}

export const VITAL_TINTS: Record<Vital['rating'], Tint> = { good: 'success', 'needs-improvement': 'warning', poor: 'danger' }

/** Display order of the Web Vitals columns: loading, interactivity, stability, then the earlier milestones. */
export const VITAL_NAMES = ['LCP', 'INP', 'CLS', 'FCP', 'TTFB'] as const

export type VitalRow = { page: string; metrics: Partial<Record<string, Vital>> }

/** One row per page, one cell per metric; pages sorted by name. */
export function vitalRows(vitals: readonly Vital[]): VitalRow[] {
  const pages = new Map<string, VitalRow>()
  for (const vital of vitals) {
    const row = pages.get(vital.page) ?? { page: vital.page, metrics: {} }
    row.metrics[vital.name] = vital
    pages.set(vital.page, row)
  }
  return [...pages.values()].sort((a, b) => a.page.localeCompare(b.page))
}

/** "14:05", the label of a per-minute point on a chart axis. */
export function minuteLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

/** Megabytes with one decimal below 100. */
export function formatMb(mb: number): string {
  return `${mb.toLocaleString(undefined, { maximumFractionDigits: mb >= 100 ? 0 : 1 })} MB`
}

export function formatPercent(percent: number): string {
  return `${percent.toLocaleString(undefined, { maximumFractionDigits: 1 })}%`
}
