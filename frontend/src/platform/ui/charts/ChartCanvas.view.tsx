import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js'
import { useMemo } from 'react'
import { Bar, Doughnut, Line } from 'react-chartjs-2'

import { useTheme } from '@/platform/ui/theme/theme.hook'

import { barData, barOptions, donutData, donutOptions, lineData, lineOptions, type ChartSpec } from './chart.config'
import { readChartPalette } from './chart.theme'

// Register only what the wrappers draw, so the rest of Chart.js is tree-shaken away.
// A new chart kind needs its controller and elements registered here.
ChartJS.register(
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
)

export type ChartCanvasProps = { spec: ChartSpec; height: number; title: string }

/** Loaded on demand by Charts.view: the only module that imports Chart.js. */
export default function ChartCanvas({ spec, height, title }: ChartCanvasProps) {
  const { resolved } = useTheme()
  // `resolved` is the cache key: the colours live in CSS variables and must be re-read after a
  // theme change, which the linter cannot see.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const palette = useMemo(() => readChartPalette(), [resolved])

  const chart = useMemo(() => {
    switch (spec.kind) {
      case 'line':
      case 'area':
        return <Line data={lineData(spec, palette, spec.kind === 'area')} options={lineOptions(palette, spec.options)} />
      case 'bar':
        return <Bar data={barData(spec, palette)} options={barOptions(palette, spec.options)} />
      case 'donut':
        return <Doughnut data={donutData(spec.series, spec.labels, palette)} options={donutOptions(palette, spec.options)} />
    }
  }, [spec, palette])

  return (
    <div role="img" aria-label={title} className="relative w-full" style={{ height }}>
      {chart}
    </div>
  )
}
