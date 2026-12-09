export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

/** Hues for badges and empty-state tiles; each maps to a `.tint-*` class in tokens.css. */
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

type StatusTone = Exclude<Tone, 'neutral'>

/** Inline notices: a 4% status wash with a hairline in the status colour. */
export const noticeClasses: Record<StatusTone, string> = {
  info: 'border-info-line bg-info-wash',
  success: 'border-success-line bg-success-wash',
  warning: 'border-warning-line bg-warning-wash',
  danger: 'border-danger-line bg-danger-wash',
}

/** The status colour of a notice's or toast's icon; meets 4.5:1 on the wash and on raised surfaces. */
export const noticeIconClasses: Record<StatusTone, string> = {
  info: 'text-info-soft-fg',
  success: 'text-success-soft-fg',
  warning: 'text-warning-soft-fg',
  danger: 'text-danger-soft-fg',
}
