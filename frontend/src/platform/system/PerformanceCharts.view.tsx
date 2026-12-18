import type { ChartOptions } from 'chart.js'
import { useMemo, type ReactNode } from 'react'

import { BarChart, Card, CardBody, CardHeader, LineChart, type ChartSeries } from '@/platform/ui'

import { formatLatency, formatMb, formatPercent, minuteLabel } from './metrics.format'
import { MONITORING_TEXT } from './monitoring.messages'
import type { Metrics, Runtime, RuntimePoint, TrafficPoint } from './system.api'

const TRAFFIC = MONITORING_TEXT.traffic
const RUNTIME = MONITORING_TEXT.runtime
const FACTS = MONITORING_TEXT.facts
const CHART_HEIGHT = 220

// Live charts redraw every 15 s; animating each update would only distract.
const LIVE_LINE: ChartOptions<'line'> = { animation: false, interaction: { mode: 'index', intersect: false } }
const LIVE_BAR: ChartOptions<'bar'> = { animation: false, interaction: { mode: 'index', intersect: false } }

/** A chart with its title, and the summary sentence that is its text alternative. */
function ChartPanel({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  return (
    <figure className="min-w-0 space-y-2 rounded-lg border border-border bg-surface-raised p-4">
      <figcaption className="text-sm font-medium text-fg">{title}</figcaption>
      {children}
      <p className="text-xs text-fg-muted">{summary}</p>
    </figure>
  )
}

function peak<T>(points: readonly T[], value: (point: T) => number | null): { value: number; point: T } | null {
  let best: { value: number; point: T } | null = null
  for (const point of points) {
    const current = value(point)
    if (current !== null && (best === null || current > best.value)) best = { value: current, point }
  }
  return best
}

function useTrafficSeries(traffic: readonly TrafficPoint[]) {
  return useMemo(() => {
    const categories = traffic.map((point) => minuteLabel(point.at))
    const volume: ChartSeries[] = [
      { name: TRAFFIC.requests, data: traffic.map((point) => point.requests) },
      { name: TRAFFIC.errors, data: traffic.map((point) => point.errors), tone: 'danger' },
    ]
    const latency: ChartSeries[] = [
      { name: TRAFFIC.p50, data: traffic.map((point) => point.p50Ms) },
      { name: TRAFFIC.p95, data: traffic.map((point) => point.p95Ms) },
    ]
    return { categories, volume, latency }
  }, [traffic])
}

/** Requests and server errors per minute, and p50/p95 per minute, for the last hour. */
export function TrafficCharts({ traffic }: { traffic: readonly TrafficPoint[] }) {
  const { categories, volume, latency } = useTrafficSeries(traffic)
  const total = traffic.reduce((sum, point) => sum + point.requests, 0)
  const errors = traffic.reduce((sum, point) => sum + point.errors, 0)
  const busiest = peak(traffic, (point) => point.requests)
  const slowest = peak(traffic, (point) => point.p95Ms)
  return (
    <Card>
      <CardHeader title={TRAFFIC.title} description={TRAFFIC.description} />
      <CardBody className="grid gap-8 xl:grid-cols-2">
        <ChartPanel
          title={TRAFFIC.requestsChart}
          summary={TRAFFIC.requestsSummary(total, errors, busiest?.value ?? 0, busiest ? minuteLabel(busiest.point.at) : '')}
        >
          <BarChart title={TRAFFIC.requestsChart} series={volume} categories={categories} height={CHART_HEIGHT} options={LIVE_BAR} />
        </ChartPanel>
        <ChartPanel
          title={TRAFFIC.latencyChart}
          summary={TRAFFIC.latencySummary(slowest ? formatLatency(slowest.value) : null, slowest ? minuteLabel(slowest.point.at) : '')}
        >
          <LineChart title={TRAFFIC.latencyChart} series={latency} categories={categories} height={CHART_HEIGHT} options={LIVE_LINE} />
        </ChartPanel>
      </CardBody>
    </Card>
  )
}

function useRuntimeSeries(history: readonly RuntimePoint[]) {
  return useMemo(() => {
    const categories = history.map((point) => minuteLabel(point.at))
    return {
      categories,
      memory: [{ name: RUNTIME.memory, data: history.map((point) => point.memoryMb) }] satisfies ChartSeries[],
      cpu: [{ name: RUNTIME.cpu, data: history.map((point) => point.cpuPercent) }] satisfies ChartSeries[],
      load: [
        { name: RUNTIME.pool, data: history.map((point) => point.dbPoolInUse) },
        { name: RUNTIME.inFlight, data: history.map((point) => point.inFlight) },
      ] satisfies ChartSeries[],
    }
  }, [history])
}

/** Memory, CPU, connections in use and requests in progress, from the monitor's samples. */
export function RuntimeCharts({ history }: { history: readonly RuntimePoint[] }) {
  const { categories, memory, cpu, load } = useRuntimeSeries(history)
  const last = history.at(-1)
  const maxOf = (value: (point: RuntimePoint) => number | null) => peak(history, value)?.value ?? 0
  return (
    <Card>
      <CardHeader title={RUNTIME.title} description={RUNTIME.description} />
      <CardBody>
        {!last || history.length < 2 ? (
          <p className="text-sm text-fg-muted">{RUNTIME.empty}</p>
        ) : (
          <div className="grid gap-8 lg:grid-cols-2 2xl:grid-cols-3">
            <ChartPanel title={RUNTIME.memoryChart} summary={RUNTIME.memorySummary(formatMb(last.memoryMb), formatMb(maxOf((point) => point.memoryMb)))}>
              <LineChart title={RUNTIME.memoryChart} series={memory} categories={categories} height={CHART_HEIGHT} options={LIVE_LINE} />
            </ChartPanel>
            <ChartPanel title={RUNTIME.cpuChart} summary={RUNTIME.cpuSummary(formatPercent(last.cpuPercent), formatPercent(maxOf((point) => point.cpuPercent)))}>
              <LineChart title={RUNTIME.cpuChart} series={cpu} categories={categories} height={CHART_HEIGHT} options={LIVE_LINE} />
            </ChartPanel>
            <ChartPanel
              title={RUNTIME.loadChart}
              summary={RUNTIME.loadSummary(maxOf((point) => point.dbPoolInUse), maxOf((point) => point.inFlight))}
            >
              <LineChart title={RUNTIME.loadChart} series={load} categories={categories} height={CHART_HEIGHT} options={LIVE_LINE} />
            </ChartPanel>
          </div>
        )}
      </CardBody>
    </Card>
  )
}

function Fact({ label, value, detail }: { label: string; value: ReactNode; detail?: ReactNode }) {
  return (
    <div className="min-w-0 space-y-0.5">
      <dt className="text-xs font-medium text-fg-muted">{label}</dt>
      <dd className="font-semibold text-fg tabular-nums">{value}</dd>
      {detail && <dd className="text-xs text-fg-muted tabular-nums">{detail}</dd>}
    </div>
  )
}

/** The process right now: memory, CPU, threads, pool and worker capacity. */
export function RuntimeFacts({ runtime, metrics }: { runtime: Runtime; metrics: Pick<Metrics, 'inFlight' | 'apdexThresholdMs'> }) {
  const { dbPool } = runtime
  const workers =
    runtime.workerThreadsInUse !== null && runtime.workerThreadsLimit !== null
      ? FACTS.workersDetail(runtime.workerThreadsInUse, runtime.workerThreadsLimit)
      : FACTS.notReported
  return (
    <Card>
      <CardHeader title={FACTS.title} />
      <CardBody>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5 text-sm sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
          <Fact label={FACTS.memory} value={formatMb(runtime.memoryMb)} detail={FACTS.memoryDetail(formatPercent(runtime.memoryPercent))} />
          <Fact label={FACTS.cpu} value={formatPercent(runtime.cpuPercent)} />
          <Fact label={FACTS.systemCpu} value={formatPercent(runtime.systemCpuPercent)} />
          <Fact label={FACTS.systemMemory} value={formatPercent(runtime.systemMemoryPercent)} />
          <Fact label={FACTS.dbPool} value={dbPool.inUse === null ? FACTS.notReported : FACTS.dbPoolDetail(dbPool.inUse, dbPool.capacity)} />
          <Fact label={FACTS.workers} value={workers} />
          <Fact label={FACTS.inFlight} value={metrics.inFlight.toLocaleString()} />
          <Fact label={FACTS.threads} value={runtime.threads.toLocaleString()} />
          <Fact label={FACTS.gc} value={FACTS.gcDetail(runtime.gcCollections)} />
          <Fact label={FACTS.apdexThreshold} value={`${metrics.apdexThresholdMs.toLocaleString()} ms`} />
          <Fact label={FACTS.pid} value={runtime.pid} />
          <Fact label={FACTS.python} value={runtime.pythonVersion} />
        </dl>
      </CardBody>
    </Card>
  )
}
