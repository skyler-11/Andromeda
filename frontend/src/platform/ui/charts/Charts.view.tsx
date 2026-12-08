import type { ChartOptions } from 'chart.js'
import { lazy, Suspense, useMemo } from 'react'

import { Skeleton } from '@/platform/ui/core/Skeleton.view'

import type { ChartSeries, ChartSpec } from './chart.config'

// Dynamic import keeps Chart.js in its own chunk, downloaded on first chart render.
const ChartCanvas = lazy(() => import('./ChartCanvas.view'))

type BaseChartProps = {
  /** Accessible name of the chart; state the key insight, e.g. "Requests per month, 2026". */
  title: string
  /** Height in pixels; the chart fills the container's width. */
  height?: number
  className?: string
}

type CartesianProps = BaseChartProps & { series: ChartSeries[]; categories: (string | number)[] }

export type LineChartProps = CartesianProps & {
  /** Chart.js options, merged at the top level over the themed defaults. */
  options?: ChartOptions<'line'>
}
export type BarChartProps = CartesianProps & { options?: ChartOptions<'bar'> }
export type DonutChartProps = BaseChartProps & { series: number[]; labels: string[]; options?: ChartOptions<'doughnut'> }

function LazyChart({ spec, title, height = 300, className }: BaseChartProps & { spec: ChartSpec }) {
  return (
    <div className={className}>
      <Suspense fallback={<Skeleton style={{ height }} />}>
        <ChartCanvas spec={spec} height={height} title={title} />
      </Suspense>
    </div>
  )
}

export function LineChart({ series, categories, options, ...rest }: LineChartProps) {
  const spec = useMemo<ChartSpec>(() => ({ kind: 'line', series, categories, options }), [series, categories, options])
  return <LazyChart spec={spec} {...rest} />
}

export function AreaChart({ series, categories, options, ...rest }: LineChartProps) {
  const spec = useMemo<ChartSpec>(() => ({ kind: 'area', series, categories, options }), [series, categories, options])
  return <LazyChart spec={spec} {...rest} />
}

export function BarChart({ series, categories, options, ...rest }: BarChartProps) {
  const spec = useMemo<ChartSpec>(() => ({ kind: 'bar', series, categories, options }), [series, categories, options])
  return <LazyChart spec={spec} {...rest} />
}

export function DonutChart({ series, labels, options, ...rest }: DonutChartProps) {
  const spec = useMemo<ChartSpec>(() => ({ kind: 'donut', series, labels, options }), [series, labels, options])
  return <LazyChart spec={spec} {...rest} />
}
