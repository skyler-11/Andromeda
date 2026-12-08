/** The user's reduced-motion preference; false where media queries are unavailable (e.g. jsdom). */
export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
