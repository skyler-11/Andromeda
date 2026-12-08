import type { ChartData, ChartOptions } from 'chart.js'

import { prefersReducedMotion } from '@/platform/ui/motion'

import { seriesColor, withAlpha, type ChartPalette } from './chart.theme'

export type ChartSeries = { name: string; data: (number | null)[] }

type Cartesian = { series: ChartSeries[]; categories: (string | number)[] }

/** What a wrapper asks the lazily loaded canvas to draw; options are merged over themed defaults. */
export type ChartSpec =
  | (Cartesian & { kind: 'line' | 'area'; options?: ChartOptions<'line'> })
  | (Cartesian & { kind: 'bar'; options?: ChartOptions<'bar'> })
  | { kind: 'donut'; series: number[]; labels: string[]; options?: ChartOptions<'doughnut'> }

const AREA_FILL_ALPHA = 0.2

function common(palette: ChartPalette) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: prefersReducedMotion() ? (false as const) : undefined,
    plugins: { legend: { labels: { color: palette.text || undefined } } },
  }
}

function axes(palette: ChartPalette) {
  const axis = { grid: { color: palette.grid || undefined }, ticks: { color: palette.text || undefined } }
  return { x: axis, y: { ...axis, beginAtZero: true } }
}

export function lineData({ series, categories }: Cartesian, palette: ChartPalette, area: boolean): ChartData<'line'> {
  return {
    labels: categories,
    datasets: series.map((item, index) => {
      const color = seriesColor(palette, index)
      return {
        label: item.name,
        data: item.data,
        borderColor: color,
        backgroundColor: area ? withAlpha(color, AREA_FILL_ALPHA) : color,
        pointBackgroundColor: color,
        fill: area,
        tension: 0.3,
      }
    }),
  }
}

export function lineOptions(palette: ChartPalette, extra?: ChartOptions<'line'>): ChartOptions<'line'> {
  return { ...common(palette), scales: axes(palette), ...extra }
}

export function barData({ series, categories }: Cartesian, palette: ChartPalette): ChartData<'bar'> {
  return {
    labels: categories,
    datasets: series.map((item, index) => ({
      label: item.name,
      data: item.data,
      backgroundColor: seriesColor(palette, index),
      borderRadius: 4,
    })),
  }
}

export function barOptions(palette: ChartPalette, extra?: ChartOptions<'bar'>): ChartOptions<'bar'> {
  return { ...common(palette), scales: axes(palette), ...extra }
}

export function donutData(series: number[], labels: string[], palette: ChartPalette): ChartData<'doughnut'> {
  return {
    labels,
    datasets: [
      {
        data: series,
        backgroundColor: series.map((_, index) => seriesColor(palette, index) ?? ''),
        borderColor: palette.surface || undefined,
        borderWidth: 2,
      },
    ],
  }
}

export function donutOptions(palette: ChartPalette, extra?: ChartOptions<'doughnut'>): ChartOptions<'doughnut'> {
  return { ...common(palette), cutout: '60%', ...extra }
}
