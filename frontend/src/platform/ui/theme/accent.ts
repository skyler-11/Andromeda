import { contrast, hexToOklch, mix, normalizeHex, oklchToHex, type Oklch } from './color'

/**
 * Personal accents. The brand colours stay the default; a user may pick one of the curated
 * palettes or any hex colour. Every accent is derived the same way and then corrected for
 * contrast so that, in both themes, labels on filled buttons reach 4.5:1, the accent reaches 3:1
 * against every surface (WCAG 1.4.11), and accent-coloured text reaches 4.5:1. The top bar keeps
 * the brand's navy start and blends into a dark shade of the accent, darkened where needed so its
 * white text keeps 4.5:1.
 */

export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const
export type Step = (typeof STEPS)[number]

/** Curated palettes, by the name saved on the account. Unknown names fall back to the brand. */
export const ACCENT_PALETTES = [
  { id: 'ocean', base: '#2563eb' },
  { id: 'teal', base: '#0f766e' },
  { id: 'forest', base: '#2f7d32' },
  { id: 'violet', base: '#7c3aed' },
  { id: 'rose', base: '#e11d48' },
  { id: 'amber', base: '#b45309' },
] as const

export type AccentPaletteId = (typeof ACCENT_PALETTES)[number]['id']
export const CUSTOM_ACCENT = 'custom'

type Roles = {
  action: string
  actionHover: string
  /** The far end of the button gradient: a deeper shade with the same label. */
  actionTo: string
  onAction: string
  text: string
  ring: string
}

/**
 * A quieter partner of the accent: the same hue at lower chroma. `tone` tints the tile (tokens.css
 * mixes it into the surface, as it does the brand's secondary 400); `fg` is the icon on it.
 */
export type Companion = { fg: string; tone: string }

export type DerivedAccent = {
  /** The colour the user asked for. */
  base: string
  scale: Record<Step, string>
  light: Roles
  dark: Roles
  /** The top bar's far end (the brand navy start stays), the same in both themes: the bar always has white text. */
  barEnd: string
  /** The calm companion for inactive Administration tiles in the sidebar, per theme. */
  companion: Record<'light' | 'dark', Companion>
  /** True when a theme uses a lighter or darker version of `base` to stay readable. */
  adjusted: boolean
}

// Perceptual lightness per step, and how much of the base colour's chroma each step keeps.
const LIGHTNESS: Record<Step, number> = { 50: 0.975, 100: 0.945, 200: 0.9, 300: 0.835, 400: 0.76, 500: 0.67, 600: 0.58, 700: 0.5, 800: 0.43, 900: 0.37, 950: 0.28 }
const CHROMA: Record<Step, number> = { 50: 0.12, 100: 0.25, 200: 0.45, 300: 0.7, 400: 0.9, 500: 1, 600: 1, 700: 0.9, 800: 0.8, 900: 0.7, 950: 0.6 }

// Platform surfaces (tokens.css). The navy and secondary hue are the default brand's: an app that
// changes them is still covered by the margins below and by src/app/brand.test.ts.
const LIGHT = { surface: '#ffffff', canvas: '#f5f7fc', muted: '#eef2f9' } as const
const DARK = { inset: '#0b0d20', canvas: '#0f1126', surface: '#1b1e45', raised: '#23275a', muted: '#2a2d5c', rowHover: '#232650' } as const
/** Labels on light fills are the brand navy, never white (design-language.md). */
export const NAVY = '#0f1126'
const LABELS = ['#ffffff', NAVY] as const

// A little above the WCAG minimums, so rounding in color-mix() never tips a pair below them.
const TEXT_MIN = 4.6
const UI_MIN = 3.1

/** Backgrounds the accent appears on in each theme, including the tinted ones it creates. */
function backgrounds(theme: 'light' | 'dark', tone400: string): { surfaces: string[]; tiles: string[] } {
  if (theme === 'light') {
    return {
      surfaces: [
        LIGHT.surface,
        LIGHT.canvas,
        LIGHT.muted,
        // Active tab and navigation row; the brightest point of the Home and sign-in glows.
        mix(tone400, LIGHT.surface, 0.12),
        mix(tone400, LIGHT.surface, 0.15),
        mix(tone400, LIGHT.canvas, 0.15),
      ],
      tiles: [mix(tone400, LIGHT.surface, 0.16), mix(tone400, LIGHT.surface, 0.1)],
    }
  }
  return {
    surfaces: [
      DARK.inset,
      DARK.canvas,
      DARK.surface,
      DARK.raised,
      DARK.muted,
      DARK.rowHover,
      mix(tone400, DARK.surface, 0.12),
      mix(tone400, DARK.surface, 0.15),
      mix(tone400, DARK.canvas, 0.15),
    ],
    tiles: [mix(tone400, DARK.surface, 0.2), mix(tone400, DARK.surface, 0.12)],
  }
}

const meets = (color: string, against: readonly string[], min: number) => against.every((other) => contrast(color, other) >= min)

/** The label (white or navy) that reads best on `fill`. */
export function bestLabel(fill: string): string {
  const [white, dark] = LABELS
  return contrast(white, fill) >= contrast(dark, fill) ? white : dark
}

/**
 * The colour nearest to `start` in lightness (same hue, chroma kept where sRGB allows) that
 * satisfies `ok`; `start` itself when it already does.
 */
function nearestPassing(start: string, ok: (hex: string) => boolean): string {
  if (ok(start)) return start
  const origin: Oklch = hexToOklch(start)
  for (let delta = 0.0025; delta <= 1; delta += 0.0025) {
    for (const l of [origin.l - delta, origin.l + delta]) {
      if (l < 0 || l > 1) continue
      const candidate = oklchToHex({ ...origin, l })
      if (ok(candidate)) return candidate
    }
  }
  return bestLabel(start) === LABELS[0] ? NAVY : LIGHT.surface
}

/** A shade moved `step` in lightness away from the label, so the label's contrast only grows. */
function awayFromLabel(action: string, label: string, step: number): string {
  const shade = hexToOklch(action)
  const towards = label === LABELS[0] ? -step : step
  return oklchToHex({ ...shade, l: Math.min(0.99, Math.max(0.01, shade.l + towards)) })
}

/** The gradient's far end: a shade towards the label (deeper under navy text), kept while the label still reads. */
function deeperOf(action: string, label: string): string {
  const shade = hexToOklch(action)
  const towards = label === LABELS[0] ? 0.05 : -0.07
  const deeper = oklchToHex({ ...shade, l: Math.min(0.99, Math.max(0.01, shade.l + towards)) })
  return contrast(label, deeper) >= TEXT_MIN ? deeper : action
}

function rolesFor(theme: 'light' | 'dark', base: string, scale: Record<Step, string>): Roles {
  const { surfaces, tiles } = backgrounds(theme, scale[400])
  const action = nearestPassing(base, (hex) => meets(hex, surfaces, UI_MIN) && contrast(bestLabel(hex), hex) >= TEXT_MIN)
  const onAction = bestLabel(action)
  const actionTo = deeperOf(action, onAction)
  const text = nearestPassing(theme === 'light' ? scale[700] : scale[300], (hex) => meets(hex, [...surfaces, ...tiles], TEXT_MIN))
  const ring = nearestPassing(theme === 'light' ? scale[600] : scale[400], (hex) => meets(hex, surfaces, UI_MIN))
  return { action, actionHover: awayFromLabel(action, onAction, 0.06), actionTo, onAction, text, ring }
}

/**
 * The labels inside the top bar (tokens.css `topbar`): white text and its near-white muted text.
 * Both must read on every stop; the bar's hover and active washes only darken, so they add contrast.
 */
const BAR_LABELS = ['#ffffff', '#eef2fa'] as const

/** The bar's far end: the accent's step 700, darkened until the bar's labels read on it. */
function barEndFrom(scale: Record<Step, string>): string {
  return nearestPassing(scale[700], (hex) => meets(hex, BAR_LABELS, TEXT_MIN))
}

/** Shades 50-950 sharing the base colour's hue, at fixed perceptual lightness. */
export function scaleFrom(base: string): Record<Step, string> {
  const { c, h } = hexToOklch(base)
  return Object.fromEntries(STEPS.map((step) => [step, oklchToHex({ l: LIGHTNESS[step], c: c * CHROMA[step], h })])) as Record<Step, string>
}

/** How much of the accent's chroma the companion keeps: the same hue, clearly calmer. */
const COMPANION_CHROMA = 0.5

/**
 * The accent's companion for one theme. The tile mixes the calm 400 into the surface at the same
 * strength tokens.css uses for the brand's secondary tile (16% light, 28% dark); the icon starts
 * from the calm 700 (light) or 200 (dark), like the secondary tint, and moves in lightness until
 * it keeps 3:1 (WCAG 1.4.11) on its tile and on every surface the sidebar uses.
 */
function companionFor(theme: 'light' | 'dark', base: string): Companion {
  const { c, h } = hexToOklch(base)
  const calm = (step: Step) => oklchToHex({ l: LIGHTNESS[step], c: c * CHROMA[step] * COMPANION_CHROMA, h })
  const tone = calm(400)
  const against =
    theme === 'light'
      ? [mix(tone, LIGHT.surface, 0.16), LIGHT.surface, LIGHT.canvas, LIGHT.muted]
      : [mix(tone, DARK.surface, 0.28), DARK.inset, DARK.canvas, DARK.surface, DARK.raised, DARK.muted, DARK.rowHover]
  const fg = nearestPassing(calm(theme === 'light' ? 700 : 200), (hex) => meets(hex, against, UI_MIN))
  return { fg, tone }
}

/** Derive the full accent from one colour. Returns null for anything that is not `#RRGGBB`. */
export function deriveAccent(color: string): DerivedAccent | null {
  const base = normalizeHex(color)
  if (!base) return null
  const scale = scaleFrom(base)
  const light = rolesFor('light', base, scale)
  const dark = rolesFor('dark', base, scale)
  return {
    base,
    scale,
    light,
    dark,
    barEnd: barEndFrom(scale),
    companion: { light: companionFor('light', base), dark: companionFor('dark', base) },
    adjusted: light.action !== base || dark.action !== base,
  }
}

/** The accent a saved preference asks for, or null for the brand colours. */
export function resolveAccent(accent: string | null | undefined, customAccent: string | null | undefined): DerivedAccent | null {
  if (accent === CUSTOM_ACCENT) return customAccent ? deriveAccent(customAccent) : null
  const palette = ACCENT_PALETTES.find((candidate) => candidate.id === accent)
  return palette ? deriveAccent(palette.base) : null
}

const ROLE_NAMES: Record<keyof Roles, string> = {
  action: 'action',
  actionHover: 'action-hover',
  actionTo: 'action-to',
  onAction: 'on-action',
  text: 'text',
  ring: 'ring',
}

/** The custom properties an accent sets on <html>; tokens.css maps them onto the semantic tokens. */
export function accentProperties(accent: DerivedAccent): Record<string, string> {
  const properties: Record<string, string> = {}
  for (const step of STEPS) properties[`--color-primary-${step}`] = accent.scale[step]
  for (const theme of ['light', 'dark'] as const) {
    const roles = accent[theme]
    for (const role of Object.keys(ROLE_NAMES) as (keyof Roles)[]) properties[`--accent-${ROLE_NAMES[role]}-${theme}`] = roles[role]
    // The fill itself is the 3:1 boundary, so the edge is the fill.
    properties[`--accent-action-edge-${theme}`] = roles.action
    properties[`--accent-companion-fg-${theme}`] = accent.companion[theme].fg
    properties[`--accent-companion-tone-${theme}`] = accent.companion[theme].tone
  }
  properties['--app-bar-to'] = accent.barEnd
  return properties
}

const ALL_PROPERTIES = [
  ...STEPS.map((step) => `--color-primary-${step}`),
  ...['light', 'dark'].flatMap((theme) => [...Object.values(ROLE_NAMES), 'action-edge', 'companion-fg', 'companion-tone'].map((role) => `--accent-${role}-${theme}`)),
  // Inline on <html>, it wins over the brand stop in tokens.css and brand.css (`:root`).
  '--app-bar-to',
]

let brand: { primary: string; secondary: string } | null = null

/**
 * Remember the brand's own colours (from tokens.css and brand.css) before a personal accent
 * overrides the primary scale on <html>. Call once at startup, before `applyAccent`.
 */
export function captureBrandColours(root: HTMLElement = document.documentElement): void {
  if (brand) return
  const style = getComputedStyle(root)
  brand = {
    primary: style.getPropertyValue('--color-primary-400').trim(),
    secondary: style.getPropertyValue('--color-secondary-700').trim(),
  }
}

/** The brand's primary and secondary colours as captured at startup; empty where CSS is not loaded (tests). */
export function brandColours(): { primary: string; secondary: string } {
  return brand ?? { primary: '', secondary: '' }
}

/** Apply an accent (null: the brand's) through the CSSOM, which a strict CSP allows. */
export function applyAccent(accent: DerivedAccent | null, root: HTMLElement = document.documentElement): void {
  for (const name of ALL_PROPERTIES) root.style.removeProperty(name)
  if (!accent) return
  for (const [name, value] of Object.entries(accentProperties(accent))) root.style.setProperty(name, value)
}
