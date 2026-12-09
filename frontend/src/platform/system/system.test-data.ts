import type { components } from '@/platform/api/schema.gen'

type Metrics = components['schemas']['MetricsOut']
type Signals = components['schemas']['SignalsOut']
type OpsAlert = components['schemas']['AlertOut']

const MINUTE = 60_000
export const ago = (ms: number) => new Date(Date.now() - ms).toISOString()

export function signals(overrides: Partial<Signals> = {}): Signals {
  return { windowMinutes: 5, requests: 120, requestsPerMinute: 24, errors: 0, errorRate: 0, p50Ms: 18, p95Ms: 240, apdex: 0.97, ...overrides }
}

/** Metrics for one quiet hour: steady traffic, one database and one optional mail server. */
export function metrics(overrides: Partial<Metrics> = {}): Metrics {
  return {
    recent: signals(),
    hour: signals({ windowMinutes: 60, requests: 1200, requestsPerMinute: 20, errors: 3, errorRate: 0.0025, p95Ms: 310, apdex: 0.95 }),
    inFlight: 2,
    apdexThresholdMs: 500,
    traffic: Array.from({ length: 60 }, (_, index) => ({
      at: ago((60 - index) * MINUTE),
      requests: index === 42 ? 90 : 20,
      errors: index === 42 ? 3 : 0,
      p50Ms: 15,
      p95Ms: index === 42 ? 1800 : 200,
      apdex: 0.95,
    })),
    runtime: {
      pid: 4242,
      pythonVersion: '3.13.1',
      memoryMb: 182.4,
      memoryPercent: 2.3,
      cpuPercent: 4.5,
      systemCpuPercent: 12,
      systemMemoryPercent: 61,
      threads: 17,
      gcCollections: [120, 10, 1],
      dbPool: { size: 5, inUse: 1, overflow: 0, capacity: 15 },
      workerThreadsInUse: 1,
      workerThreadsLimit: 40,
    },
    runtimeHistory: [
      { at: ago(2 * MINUTE), memoryMb: 170, cpuPercent: 3, dbPoolInUse: 0, inFlight: 1 },
      { at: ago(MINUTE), memoryMb: 182.4, cpuPercent: 9.5, dbPoolInUse: 2, inFlight: 3 },
    ],
    dependencies: [
      { name: 'Database', critical: true, up: true, latencyMs: 2.4, checkedAt: ago(10_000), error: null },
      { name: 'Mail server', critical: false, up: false, latencyMs: null, checkedAt: ago(10_000), error: 'Timeout' },
    ],
    vitals: [
      { page: '/', name: 'LCP', count: 12, p75: 1840, rating: 'good' },
      { page: '/', name: 'CLS', count: 12, p75: 0.1234, rating: 'needs-improvement' },
      { page: '/requests/:id', name: 'INP', count: 4, p75: 620, rating: 'poor' },
    ],
    openAlerts: 0,
    ...overrides,
  }
}

export function opsAlert(overrides: Partial<OpsAlert> = {}): OpsAlert {
  return {
    id: 7,
    rule: 'dependency',
    subject: 'Mail server',
    severity: 'warning',
    status: 'open',
    message: 'Mail server is not reachable.',
    value: 'Timeout',
    openedAt: ago(30 * MINUTE),
    lastSeenAt: ago(MINUTE),
    resolvedAt: null,
    acknowledgedAt: null,
    acknowledgedBy: null,
    ...overrides,
  }
}

export function alertPage(items: OpsAlert[], notify: string[] = [], page = 1, totalPages = items.length ? 1 : 0) {
  return { items, notify, page, pageSize: 20, total: items.length, totalPages }
}
