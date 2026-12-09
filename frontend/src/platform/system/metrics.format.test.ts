import { describe, expect, it } from 'vitest'

import {
  alertName,
  apdexRating,
  errorRateTint,
  formatApdex,
  formatLatency,
  formatPerMinute,
  formatRatio,
  formatVital,
  vitalRows,
} from './metrics.format'

describe('signal formatting', () => {
  it.each([
    [1, 'good'],
    [0.851, 'good'],
    [0.85, 'fair'],
    [0.71, 'fair'],
    [0.7, 'poor'],
    [0, 'poor'],
  ] as const)('rates Apdex %s as %s, on the same limits as the alert rule', (apdex, rating) => {
    expect(apdexRating(apdex)).toBe(rating)
  })

  it('formats Apdex with two decimals and a dash without traffic', () => {
    expect(formatApdex(0.9)).toBe('0.90')
    expect(formatApdex(null)).toBe('–')
  })

  it('formats error rates as percentages with sensible precision', () => {
    expect(formatRatio(0)).toBe('0%')
    expect(formatRatio(0.0042)).toBe('0.42%')
    expect(formatRatio(0.031)).toBe('3.1%')
    expect(formatRatio(0.125)).toBe('13%')
  })

  it('colours error rates from the alert limits', () => {
    expect(errorRateTint(0.005)).toBeUndefined()
    expect(errorRateTint(0.01)).toBe('warning')
    expect(errorRateTint(0.05)).toBe('danger')
  })

  it('formats requests per minute and latency', () => {
    expect(formatPerMinute(12.345)).toBe('12.3')
    expect(formatPerMinute(240.6)).toBe('241')
    expect(formatLatency(240)).toBe('240 ms')
    expect(formatLatency(1530)).toBe('1.53 s')
    expect(formatLatency(null)).toBe('–')
  })
})

describe('Web Vitals formatting', () => {
  it('shows CLS as a unitless score with three decimals and the others as times', () => {
    expect(formatVital('CLS', 0.1)).toBe('0.100')
    expect(formatVital('CLS', 0.12345)).toBe('0.123')
    expect(formatVital('LCP', 1840)).toBe('1.84 s')
    expect(formatVital('INP', 96)).toBe('96 ms')
  })

  it('pivots the server list to one row per page, sorted by page', () => {
    const rows = vitalRows([
      { page: '/requests/:id', name: 'INP', count: 1, p75: 50, rating: 'good' },
      { page: '/', name: 'LCP', count: 2, p75: 900, rating: 'good' },
      { page: '/', name: 'CLS', count: 2, p75: 0.01, rating: 'good' },
    ])
    expect(rows.map((row) => row.page)).toEqual(['/', '/requests/:id'])
    expect(Object.keys(rows[0]?.metrics ?? {})).toEqual(['LCP', 'CLS'])
  })
})

describe('alert names', () => {
  it('names the rule and adds the subject unless it repeats the rule', () => {
    expect(alertName({ rule: 'dependency', subject: 'Mail server' })).toBe('Dependency down: Mail server')
    expect(alertName({ rule: 'memory', subject: 'memory' })).toBe('Memory')
    expect(alertName({ rule: 'custom_rule', subject: '' })).toBe('custom_rule')
  })
})
