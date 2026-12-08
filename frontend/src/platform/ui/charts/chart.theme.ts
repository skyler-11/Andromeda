const SERIES_VARIABLES = ['--app-chart-1', '--app-chart-2', '--app-chart-3', '--app-chart-4', '--app-chart-5', '--app-chart-6']

export type ChartPalette = { series: string[]; text: string; grid: string; surface: string }

/** Colours come from the live CSS variables, so brand.css and the dark theme apply to charts too. */
export function readChartPalette(root: HTMLElement = document.documentElement): ChartPalette {
  const style = getComputedStyle(root)
  const read = (name: string) => style.getPropertyValue(name).trim()
  return {
    series: SERIES_VARIABLES.map(read).filter(Boolean),
    text: read('--app-fg-muted'),
    grid: read('--app-border'),
    surface: read('--app-surface'),
  }
}

export function seriesColor(palette: ChartPalette, index: number): string | undefined {
  return palette.series.length > 0 ? palette.series[index % palette.series.length] : undefined
}

/** 8-digit hex with alpha, for area fills; other colour formats are returned unchanged. */
export function withAlpha(color: string | undefined, alpha: number): string | undefined {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return color
  return `${color}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`
}

export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

