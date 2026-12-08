export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

/** Accent hues for icon tiles, badges and navigation; each maps to a `.tint-*` class in tokens.css. */
export type Tint = 'primary' | 'secondary' | 'neutral' | 'success' | 'warning' | 'danger' | 'info'

export const tintClass: Record<Tint, string> = {
  primary: 'tint-primary',
  secondary: 'tint-secondary',
  neutral: 'tint-neutral',
  success: 'tint-success',
  warning: 'tint-warning',
  danger: 'tint-danger',
  info: 'tint-info',
}

/** Soft background, readable text and a subtle border for each tone; all switch with the theme. */
export const toneClasses: Record<Tone, string> = {
  neutral: 'border-border bg-surface-muted text-fg',
  info: 'border-info-soft-border bg-info-soft text-info-soft-fg',
  success: 'border-success-soft-border bg-success-soft text-success-soft-fg',
  warning: 'border-warning-soft-border bg-warning-soft text-warning-soft-fg',
  danger: 'border-danger-soft-border bg-danger-soft text-danger-soft-fg',
}
