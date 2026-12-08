export const UNKNOWN_BROWSER = 'Unknown browser'

// Order matters: Edge and Opera also claim "Chrome", and Chrome claims "Safari".
const BROWSERS: readonly [RegExp, string][] = [
  [/\bEdg(e|A|iOS)?\//, 'Edge'],
  [/\b(OPR|Opera)\//, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\b(Firefox|FxiOS)\//, 'Firefox'],
  [/\b(HeadlessChrome|Chrome|CriOS|Chromium)\//, 'Chrome'],
  [/\bVersion\/[\d.]+.*\bSafari\//, 'Safari'],
]

// iPhone and iPad before Mac (iPadOS may say "Macintosh"), Android before Linux.
const SYSTEMS: readonly [RegExp, string][] = [
  [/\biPhone\b/, 'iPhone'],
  [/\biPad\b/, 'iPad'],
  [/\bAndroid\b/, 'Android'],
  [/\bWindows\b/, 'Windows'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\bMac OS X\b|\bMacintosh\b/, 'macOS'],
  [/\bLinux\b/, 'Linux'],
]

const match = (value: string, table: readonly [RegExp, string][]) => table.find(([pattern]) => pattern.test(value))?.[1]

/**
 * A short label such as "Edge on Windows" for a raw User-Agent header. Only well-known browsers are
 * named; anything else (scripts, unusual clients, missing headers) is "Unknown browser".
 */
export function describeUserAgent(userAgent: string | null | undefined): string {
  if (!userAgent) return UNKNOWN_BROWSER
  const browser = match(userAgent, BROWSERS)
  if (!browser) return UNKNOWN_BROWSER
  const system = match(userAgent, SYSTEMS)
  return system ? `${browser} on ${system}` : browser
}
