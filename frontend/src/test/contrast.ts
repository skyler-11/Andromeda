/**
 * WCAG 2.x contrast for the design tokens. Parses the flat custom-property blocks of the token
 * CSS (`@theme`, `:root, .light`, `.dark`) and resolves `var()` chains to hex colours.
 */

type Mode = 'light' | 'dark'
type Variables = Map<string, string>

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

/** Later declarations win, as in the cascade: pass platform tokens first, then the brand file. */
export function parseTokens(...sources: string[]): Record<Mode, Variables> {
  const base: Variables = new Map()
  const dark: Variables = new Map()
  for (const source of sources) {
    for (const block of stripComments(source).matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      const selector = (block[1] ?? '').split(';').pop()?.trim() ?? ''
      const target = selector === '.dark' ? dark : base
      for (const declaration of (block[2] ?? '').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
        target.set(declaration[1] ?? '', (declaration[2] ?? '').trim())
      }
    }
  }
  return { light: base, dark: new Map([...base, ...dark]) }
}

const MIX = /^color-mix\(in srgb, (\S+) (\d+(?:\.\d+)?)%, (\S+)\)$/

function mixHex(a: string, b: string, weight: number): string {
  const channel = (hex: string, index: number) => parseInt(hex.slice(index, index + 2), 16)
  return `#${[1, 3, 5]
    .map((index) => Math.round(channel(a, index) * weight + channel(b, index) * (1 - weight)))
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')}`
}

/** Resolve a token to a 6-digit hex colour, following `var()` and opaque sRGB `color-mix()`. */
export function resolveColor(variables: Variables, name: string, depth = 0): string {
  const value = variables.get(name)
  if (value === undefined) throw new Error(`Undefined token ${name}`)
  return resolveValue(variables, value, name, depth)
}

function resolveValue(variables: Variables, value: string, name: string, depth: number): string {
  if (depth > 10) throw new Error(`Token ${name} nests too deeply`)
  const reference = /^var\((--[\w-]+)\)$/.exec(value)
  if (reference?.[1]) return resolveColor(variables, reference[1], depth + 1)
  const mix = MIX.exec(value)
  if (mix) {
    const [, first = '', percent = '0', second = ''] = mix
    const a = resolveValue(variables, first, name, depth + 1)
    const b = resolveValue(variables, second, name, depth + 1)
    return mixHex(a, b, Number(percent) / 100)
  }
  if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`Token ${name} is not a 6-digit hex colour: ${value}`)
  return value
}
function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a)
  return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05)
}

const TEXT = 4.5
const UI = 3

/** Surfaces that carry controls (inputs, buttons, focus rings). */
const CONTROL_SURFACES = [
  '--app-canvas',
  '--app-surface',
  '--app-surface-muted',
  '--app-surface-raised',
  '--app-row-hover',
  '--app-accent-quiet',
]

/** Every surface text sits on, including the brand-moment hero and the notice washes. */
const SURFACES = [
  ...CONTROL_SURFACES,
  '--app-hero-from',
  '--app-hero-to',
  ...['info', 'success', 'warning', 'danger'].map((tone) => `--app-${tone}-wash`),
]

/** Tint hues used by badges and empty-state tiles. */
export const TINTS = ['primary', 'secondary', 'neutral', 'success', 'warning', 'danger', 'info']

/** Key foreground/background pairs every theme must satisfy, with the WCAG minimum for each. */
export const CONTRAST_PAIRS: { fg: string; bg: string; min: number }[] = [
  ...SURFACES.flatMap((bg) => [
    { fg: '--app-fg', bg, min: TEXT },
    { fg: '--app-fg-muted', bg, min: TEXT },
    { fg: '--app-accent', bg, min: TEXT },
    { fg: '--app-ring', bg, min: UI },
    { fg: '--app-danger-soft-fg', bg, min: TEXT },
  ]),
  ...CONTROL_SURFACES.flatMap((bg) => [
    { fg: '--app-border-strong', bg, min: UI },
    { fg: '--app-action-edge', bg, min: UI },
  ]),
  { fg: '--app-on-action', bg: '--app-action', min: TEXT },
  { fg: '--app-on-action', bg: '--app-action-hover', min: TEXT },
  { fg: '--app-on-action-alt', bg: '--app-action-alt', min: TEXT },
  { fg: '--app-on-action-alt', bg: '--app-action-alt-hover', min: TEXT },
  { fg: '--app-on-danger-solid', bg: '--app-danger-solid', min: TEXT },
  { fg: '--app-on-danger-solid', bg: '--app-danger-solid-hover', min: TEXT },
  ...['info', 'success', 'warning', 'danger'].flatMap((tone) => [
    { fg: `--app-${tone}-soft-fg`, bg: `--app-${tone}-soft`, min: TEXT },
    // Notice title and icon on its wash.
    { fg: `--app-${tone}-soft-fg`, bg: `--app-${tone}-wash`, min: TEXT },
  ]),
  ...[1, 2, 3, 4, 5, 6].map((index) => ({ fg: `--app-chart-${index}`, bg: '--app-surface', min: UI })),
  // The brand mark: white initials on the brand colour.
  { fg: '--app-on-mark', bg: '--app-mark', min: TEXT },
  ...TINTS.flatMap((tint) => [
    // Icon on its tile; badge text on its tile.
    { fg: `--app-tint-${tint}-fg`, bg: `--app-tint-${tint}-tile`, min: TEXT },
    { fg: `--app-tint-${tint}-fg`, bg: `--app-tint-${tint}-soft`, min: TEXT },
    { fg: '--app-fg', bg: `--app-tint-${tint}-soft`, min: TEXT },
    { fg: `--app-tint-${tint}-fg`, bg: '--app-surface', min: UI },
    // Text on the filled tint, e.g. a "New" pill.
    { fg: `--app-tint-${tint}-on-solid`, bg: `--app-tint-${tint}-solid`, min: TEXT },
  ]),
]

export type ContrastFailure = { mode: Mode; fg: string; bg: string; ratio: number; min: number }

export function contrastFailures(...sources: string[]): ContrastFailure[] {
  const tokens = parseTokens(...sources)
  return (['light', 'dark'] as const).flatMap((mode) =>
    CONTRAST_PAIRS.map(({ fg, bg, min }) => {
      const ratio = contrastRatio(resolveColor(tokens[mode], fg), resolveColor(tokens[mode], bg))
      return { mode, fg, bg, min, ratio: Math.round(ratio * 100) / 100 }
    }).filter((pair) => pair.ratio < pair.min),
  )
}
