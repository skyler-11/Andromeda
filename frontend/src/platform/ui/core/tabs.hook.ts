import { useCallback, useEffect, useLayoutEffect, useState, type CSSProperties } from 'react'

export type Overflow = { start: boolean; end: boolean }

/** Which ends of a horizontally scrolling element hide content. */
function overflowOf(element: HTMLElement): Overflow {
  const max = element.scrollWidth - element.clientWidth
  return { start: element.scrollLeft > 1, end: max - element.scrollLeft > 1 }
}

/** Tracks overflow of the tab list on scroll and resize. */
export function useOverflow(element: HTMLElement | null): Overflow {
  const [overflow, setOverflow] = useState<Overflow>({ start: false, end: false })
  const update = useCallback((target: HTMLElement) => {
    const next = overflowOf(target)
    setOverflow((current) => (current.start === next.start && current.end === next.end ? current : next))
  }, [])
  useEffect(() => {
    if (!element) return
    const onChange = () => update(element)
    const observer = new ResizeObserver(onChange)
    observer.observe(element)
    element.addEventListener('scroll', onChange, { passive: true })
    // The first measurement, once the browser has laid the list out.
    const frame = requestAnimationFrame(onChange)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      element.removeEventListener('scroll', onChange)
    }
  }, [element, update])
  return overflow
}

export type Indicator = { left: number; width: number; animate: boolean } | null

/**
 * Position of the sliding indicator under the selected tab, measured from the tab itself so it
 * follows labels of any width, web-font swaps and resizes. Null until the tab has a size (no
 * layout yet, e.g. in tests): the selected tab then draws its own fill. The first placement does
 * not animate; later ones slide (CSS turns that off under reduced motion).
 */
export function useIndicator(list: HTMLElement | null, selected: number): Indicator {
  const [indicator, setIndicator] = useState<Indicator>(null)
  const measure = useCallback(() => {
    const tab = list?.querySelectorAll<HTMLElement>('[role="tab"]')[selected]
    if (!tab || tab.offsetWidth === 0) {
      setIndicator(null)
      return
    }
    const left = tab.offsetLeft
    const width = tab.offsetWidth
    setIndicator((current) =>
      current && current.left === left && current.width === width ? current : { left, width, animate: current !== null },
    )
  }, [list, selected])

  // Layout is an external system here: the position can only be read after the DOM is laid out.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- measuring layout before paint, so the pill never lags a frame
  useLayoutEffect(measure, [measure])

  useEffect(() => {
    if (!list) return
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    for (const tab of list.querySelectorAll('[role="tab"]')) observer.observe(tab)
    return () => observer.disconnect()
  }, [list, measure])

  return indicator
}

const FADE = '28px'

/** Fade the edges that hide tabs, so the list reads as scrollable without a scrollbar. */
export function fadeMask({ start, end }: Overflow): CSSProperties | undefined {
  if (!start && !end) return undefined
  const mask = `linear-gradient(to right, ${start ? 'transparent' : '#000'}, #000 ${FADE}, #000 calc(100% - ${FADE}), ${end ? 'transparent' : '#000'})`
  return { maskImage: mask, WebkitMaskImage: mask }
}
