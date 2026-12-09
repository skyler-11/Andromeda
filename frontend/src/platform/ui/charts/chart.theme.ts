const SERIES_VARIABLES = ['--app-chart-1', '--app-chart-2', '--app-chart-3', '--app-chart-4', '--app-chart-5', '--app-chart-6']

/** Status colours for series that mean a status (e.g. errors); the text-grade tokens, so lines reach 3:1. */
export type SeriesTone = 'danger' | 'warning' | 'success'

export type ChartPalette = { series: string[]; text: string; grid: string; surface: string; tones?: Partial<Record<SeriesTone, string>> }

/** Colours come from the live CSS variables, so brand.css and the dark theme apply to charts too. */
export function readChartPalette(root: HTMLElement = document.documentElement): ChartPalette {
  const style = getComputedStyle(root)
  const read = (name: string) => style.getPropertyValue(name).trim()
  return {
    series: SERIES_VARIABLES.map(read).filter(Boolean),
    text: read('--app-fg-muted'),
    grid: read('--app-border'),
    surface: read('--app-surface'),
    tones: { danger: read('--app-danger-soft-fg'), warning: read('--app-warning-soft-fg'), success: read('--app-success-soft-fg') },
  }
}

export function seriesColor(palette: ChartPalette, index: number, tone?: SeriesTone): string | undefined {
  const toned = tone ? palette.tones?.[tone] : undefined
  if (toned) return toned
  return palette.series.length > 0 ? palette.series[index % palette.series.length] : undefined
}

/** 8-digit hex with alpha, for area fills; other colour formats are returned unchanged. */
export function withAlpha(color: string | undefined, alpha: number): string | undefined {
  if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return color
  return `${color}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`
}
