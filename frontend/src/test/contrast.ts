/**
 * WCAG 2.x contrast for the design tokens. Parses the flat custom-property blocks of the token
 * CSS (`@theme`, `:root, .light`, `.dark`) and resolves `var()` chains to hex colours.
 */

type Mode = 'light' | 'dark'
type Variables = Map<string, string>
type Parsed = Record<Mode, Variables> & { scopes: Map<string, Variables> }

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
}

/** Where a block's custom properties apply; null for blocks the contrast test ignores. */
function targetOf(selector: string): Mode | `scope:${string}` | null {
  const normalized = selector.replace(/\s+/g, ' ').trim()
  if (normalized === '.dark') return 'dark'
  if (/^@theme\b/.test(normalized) || [':root', ':root, .light', '.light'].includes(normalized)) return 'light'
  const utility = /^@utility ([\w-]+)$/.exec(normalized)
  return utility?.[1] ? `scope:${utility[1]}` : null
}

/**
 * Later declarations win, as in the cascade: pass platform tokens first, then the brand file.
 * `@utility` blocks that set tokens (the top bar) are kept as scopes applied over either theme.
 */
export function parseTokens(...sources: string[]): Parsed {
  const base: Variables = new Map()
  const dark: Variables = new Map()
  const scopes = new Map<string, Variables>()
  for (const source of sources) {
    for (const block of stripComments(source).matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      const target = targetOf((block[1] ?? '').split(';').pop() ?? '')
      if (!target) continue
      let variables = target === 'light' ? base : target === 'dark' ? dark : scopes.get(target.slice(6))
      if (!variables) {
        variables = new Map()
        scopes.set(target.slice(6), variables)
      }
      for (const declaration of (block[2] ?? '').matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
        variables.set(declaration[1] ?? '', (declaration[2] ?? '').trim())
      }
    }
  }
  return { light: base, dark: new Map([...base, ...dark]), scopes }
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

const RGBA = /^rgb\((\d+) (\d+) (\d+) \/ (\d*\.?\d+)\)$/

/** A token over `background`: opaque tokens as they are, `rgb(r g b / a)` composited onto it. */
function over(variables: Variables, name: string, background: string): string {
  const value = variables.get(name) ?? ''
  const rgba = RGBA.exec(value)
  if (!rgba) return resolveColor(variables, name)
  const [, r = '0', g = '0', b = '0', alpha = '1'] = rgba
  const top = `#${[r, g, b].map((channel) => Number(channel).toString(16).padStart(2, '0')).join('')}`
  return mixHex(top, background, Number(alpha))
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

/** Surfaces that carry controls (inputs, buttons, focus rings), including the active tab and row. */
const CONTROL_SURFACES = [
  '--app-canvas',
  '--app-surface',
  '--app-surface-muted',
  '--app-surface-raised',
  '--app-inset',
  '--app-row-hover',
  '--app-accent-quiet',
]

/** Every surface text sits on, including the brightest point of the Home glow and the notice washes. */
const SURFACES = [
  ...CONTROL_SURFACES,
  '--app-glow-solid',
  ...['info', 'success', 'warning', 'danger'].map((tone) => `--app-${tone}-wash`),
]

/**
 * Muted text stays off the accent fill and the glows (the active tab and row carry accent or
 * primary text); at the spec's 12% and 15% it would fall just under 4.5:1 in dark mode.
 */
const MUTED_SURFACES = SURFACES.filter((surface) => !['--app-accent-quiet', '--app-glow-solid'].includes(surface))

/** Tint hues used by badges, empty-state tiles and the sidebar's section tiles. */
export const TINTS = ['primary', 'secondary', 'neutral', 'success', 'warning', 'danger', 'info']

/** Surfaces the sidebar's tiles sit on (the column, a hovered or open entry). */
const SIDEBAR_SURFACES = ['--app-canvas', '--app-surface', '--app-surface-muted', '--app-surface-raised', '--app-inset', '--app-row-hover']

/** Key foreground/background pairs every theme must satisfy, with the WCAG minimum for each. */
export const CONTRAST_PAIRS: { fg: string; bg: string; min: number }[] = [
  ...SURFACES.flatMap((bg) => [
    { fg: '--app-fg', bg, min: TEXT },
    { fg: '--app-accent', bg, min: TEXT },
    { fg: '--app-ring', bg, min: UI },
    { fg: '--app-danger-soft-fg', bg, min: TEXT },
  ]),
  ...MUTED_SURFACES.map((bg) => ({ fg: '--app-fg-muted', bg, min: TEXT })),
  // Sign-in: only the theme menu sits on the page's glow; everything else is on the card.
  { fg: '--app-fg', bg: '--app-auth-glow-solid', min: TEXT },
  { fg: '--app-ring', bg: '--app-auth-glow-solid', min: UI },
  ...CONTROL_SURFACES.flatMap((bg) => [
    { fg: '--app-border-strong', bg, min: UI },
    { fg: '--app-action-edge', bg, min: UI },
  ]),
  // Primary buttons: navy text on both ends of the gradient and on its hover.
  { fg: '--app-on-action', bg: '--app-action', min: TEXT },
  { fg: '--app-on-action', bg: '--app-action-to', min: TEXT },
  { fg: '--app-on-action', bg: '--app-action-hover', min: TEXT },
  { fg: '--app-on-action-alt', bg: '--app-action-alt', min: TEXT },
  { fg: '--app-on-action-alt', bg: '--app-action-alt-hover', min: TEXT },
  { fg: '--app-on-danger-solid', bg: '--app-danger-solid', min: TEXT },
  { fg: '--app-on-danger-solid', bg: '--app-danger-solid-hover', min: TEXT },
  // Gold marks (borders, dots, icons) sit on surfaces; gold-strong may carry meaning as text.
  ...['--app-surface', '--app-surface-raised'].map((bg) => ({ fg: '--app-gold', bg, min: UI })),
  ...['--app-canvas', '--app-surface', '--app-surface-raised'].map((bg) => ({ fg: '--app-gold-strong', bg, min: TEXT })),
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
  // The accent's calm companion (inactive Administration tiles): an icon, so 3:1 on its tile and the column.
  ...['--app-tint-companion-tile', ...SIDEBAR_SURFACES].map((bg) => ({ fg: '--app-tint-companion-fg', bg, min: UI })),
]

const BAR_STOPS = ['--app-bar-from', '--app-bar-via', '--app-bar-to']

/**
 * The top bar: text, focus ring and the hover/active washes on every stop of its gradient. The
 * washes are translucent, so each is composited onto the stop it covers.
 */
export const TOPBAR_PAIRS: { fg: string; bg: string; wash?: string; min: number }[] = BAR_STOPS.flatMap((bg) => [
  { fg: '--app-fg', bg, min: TEXT },
  { fg: '--app-fg-muted', bg, min: TEXT },
  { fg: '--app-ring', bg, min: UI },
  { fg: '--app-fg', bg, wash: '--app-surface-muted', min: TEXT },
  { fg: '--app-fg-muted', bg, wash: '--app-surface-muted', min: TEXT },
  { fg: '--app-accent', bg, wash: '--app-accent-quiet', min: TEXT },
  { fg: '--app-ring', bg, wash: '--app-surface-muted', min: UI },
])

export type ContrastFailure = { mode: Mode; fg: string; bg: string; ratio: number; min: number }

const rounded = (ratio: number) => Math.round(ratio * 100) / 100

export function contrastFailures(...sources: string[]): ContrastFailure[] {
  const tokens = parseTokens(...sources)
  return (['light', 'dark'] as const).flatMap((mode) => {
    const page = CONTRAST_PAIRS.map(({ fg, bg, min }) => {
      const ratio = contrastRatio(resolveColor(tokens[mode], fg), resolveColor(tokens[mode], bg))
      return { mode, fg, bg, min, ratio: rounded(ratio) }
    })
    const bar = tokens.scopes.get('topbar')
    const barVariables: Variables = new Map([...tokens[mode], ...(bar ?? [])])
    const topbar = bar
      ? TOPBAR_PAIRS.map(({ fg, bg, wash, min }) => {
          const stop = resolveColor(barVariables, bg)
          const background = wash ? over(barVariables, wash, stop) : stop
          const ratio = contrastRatio(over(barVariables, fg, background), background)
          return { mode, fg: `topbar ${fg}`, bg: wash ? `${bg} + ${wash}` : bg, min, ratio: rounded(ratio) }
        })
      : []
    return [...page, ...topbar].filter((pair) => pair.ratio < pair.min)
  })
}
