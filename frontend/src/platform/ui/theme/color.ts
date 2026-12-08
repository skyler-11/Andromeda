/**
 * Colour maths for personal accents: hex <-> sRGB, WCAG 2.x contrast, and OKLCH (perceptual
 * lightness, chroma, hue) to derive shades whose lightness behaves predictably across hues.
 */

export type Rgb = readonly [number, number, number]
export type Oklch = { l: number; c: number; h: number }

const HEX = /^#?([0-9a-f]{6})$/i

/** `#RRGGBB` in lower case, or null when the input is not a 6-digit hex colour. */
export function normalizeHex(value: string): string | null {
  const match = HEX.exec(value.trim())
  return match?.[1] ? `#${match[1].toLowerCase()}` : null
}

/** sRGB channels 0..1. Assumes a valid hex (use `normalizeHex` on user input first). */
export function hexToRgb(hex: string): Rgb {
  const value = hex.replace('#', '')
  return [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16) / 255) as unknown as Rgb
}

export function rgbToHex(rgb: Rgb): string {
  return `#${rgb
    .map((channel) => Math.round(Math.min(1, Math.max(0, channel)) * 255).toString(16).padStart(2, '0'))
    .join('')}`
}

const toLinear = (channel: number) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
const fromLinear = (channel: number) => (channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055)

/** WCAG relative luminance. */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(toLinear) as unknown as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio, 1..21. */
export function contrast(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (lighter + 0.05) / (darker + 0.05)
}

/** Opaque sRGB mix, as CSS `color-mix(in srgb, a weight%, b)`. */
export function mix(a: string, b: string, weight: number): string {
  const first = hexToRgb(a)
  const second = hexToRgb(b)
  return rgbToHex(first.map((channel, index) => channel * weight + (second[index] ?? 0) * (1 - weight)) as unknown as Rgb)
}

// OKLab, after Björn Ottosson (https://bottosson.github.io/posts/oklab/, public domain formulas).
function linearToOklab([r, g, b]: Rgb): Rgb {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function oklabToLinear([L, a, b]: Rgb): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

export function hexToOklch(hex: string): Oklch {
  const [l, a, b] = linearToOklab(hexToRgb(hex).map(toLinear) as unknown as Rgb)
  const h = (Math.atan2(b, a) * 180) / Math.PI
  return { l, c: Math.hypot(a, b), h: h < 0 ? h + 360 : h }
}

const EPSILON = 1e-4
const inGamut = (rgb: Rgb) => rgb.every((channel) => channel >= -EPSILON && channel <= 1 + EPSILON)

/** The OKLCH colour as hex; chroma is reduced until it fits in sRGB, keeping lightness and hue. */
export function oklchToHex({ l, c, h }: Oklch): string {
  const lightness = Math.min(1, Math.max(0, l))
  const radians = (h * Math.PI) / 180
  let chroma = c
  for (;;) {
    const linear = oklabToLinear([lightness, chroma * Math.cos(radians), chroma * Math.sin(radians)])
    if (inGamut(linear) || chroma < 0.001) return rgbToHex(linear.map((channel) => fromLinear(Math.min(1, Math.max(0, channel)))) as unknown as Rgb)
    chroma *= 0.95
  }
}
