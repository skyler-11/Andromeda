import { useCallback, useLayoutEffect, useRef, useState } from 'react'

/** Below this container width the actions always fold into the menu (phones, narrow panes). */
const ALWAYS_COMPACT_BELOW = 640

/**
 * Whether the row actions should fold into a "More" menu: when the table would otherwise be wider
 * than its frame (so there is never a horizontal scrollbar just for actions), or on narrow screens.
 * It folds while the table overflows and unfolds once the frame is as wide as the table needed.
 */
export function useCompactActions(enabled: boolean, content: unknown): [(element: HTMLDivElement | null) => void, boolean] {
  const [element, setElement] = useState<HTMLDivElement | null>(null)
  const [compact, setCompact] = useState(false)
  // Width the expanded table needed when it last overflowed.
  const needed = useRef(0)

  const check = useCallback(
    (frame: HTMLDivElement) => {
      const width = frame.clientWidth
      if (width === 0) return
      setCompact((current) => {
        if (width < ALWAYS_COMPACT_BELOW) return true
        if (!current) {
          if (frame.scrollWidth <= width + 1) return false
          needed.current = frame.scrollWidth
          return true
        }
        return width < needed.current
      })
    },
    [],
  )

  // Measured again after every switch and content change, before paint: unfolding may overflow again.
  useLayoutEffect(() => {
    if (enabled && element) check(element)
  }, [enabled, element, check, compact, content])

  useLayoutEffect(() => {
    if (!enabled || !element) return
    const observer = new ResizeObserver(() => check(element))
    observer.observe(element)
    return () => observer.disconnect()
  }, [enabled, element, check])

  return [setElement, enabled && compact]
}
