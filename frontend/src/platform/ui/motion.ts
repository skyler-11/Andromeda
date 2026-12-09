import type { CSSProperties } from 'react'

/** The user's reduced-motion preference; false where media queries are unavailable (e.g. jsdom). */
export function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Staggered lists stop adding delay after this many items (motion.css caps it the same way). */
export const STAGGER_CAP = 12

/** The inline variable that delays a staggered item (`animate-list-item-in`, `animate-row-enter`, `animate-bar-grow`). */
export function staggerStyle(index: number): CSSProperties {
  return { '--stagger-index': Math.min(index, STAGGER_CAP) } as CSSProperties
}

/**
 * Marks <html data-page-hidden> while the tab is hidden, which pauses every CSS animation
 * (motion.css), so loaders and hero decorations cost nothing in background tabs. Returns a cleanup.
 */
export function watchPageVisibility(root: HTMLElement = document.documentElement): () => void {
  const sync = () => root.toggleAttribute('data-page-hidden', document.visibilityState === 'hidden')
  sync()
  document.addEventListener('visibilitychange', sync)
  return () => {
    document.removeEventListener('visibilitychange', sync)
    root.removeAttribute('data-page-hidden')
  }
}
