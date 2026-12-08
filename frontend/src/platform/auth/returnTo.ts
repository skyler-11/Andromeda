/**
 * Where to go after signing in. Only a same-origin relative path is accepted: it must start with
 * one `/`, not `//` or `/\` (browsers read both as another host), contain no control characters or
 * whitespace (URL parsing drops tabs and newlines, so `/\t/evil.example` would become
 * `//evil.example`), and still resolve to this origin. Anything else returns `/`.
 */
export function safeReturnTo(value: unknown, origin: string = window.location.origin): string {
  if (typeof value !== 'string' || value.length > 2048) return '/'
  if (!/^\/(?![/\\])/.test(value)) return '/'
  // eslint-disable-next-line no-control-regex -- control characters are exactly what is rejected
  if (/[\u0000-\u0020\u007f\\]/.test(value)) return '/'
  try {
    const url = new URL(value, origin)
    if (url.origin !== origin) return '/'
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return '/'
  }
}
