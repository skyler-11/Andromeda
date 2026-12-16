import { useLayoutEffect, useState, type RefObject } from 'react'

const MIN_HEIGHT = 160
const BOTTOM_SPACE = 80

/** Leave room for the app shell while keeping the log area inside the viewport. */
export function useLogViewport(area: RefObject<HTMLElement | null>) {
  const [height, setHeight] = useState(MIN_HEIGHT)

  useLayoutEffect(() => {
    const element = area.current
    if (!element) return
    const measure = () => {
      const available = window.innerHeight - element.getBoundingClientRect().top - BOTTOM_SPACE
      setHeight(Math.max(MIN_HEIGHT, Math.floor(available)))
    }
    const observer = new ResizeObserver(measure)
    for (let parent = element.parentElement; parent; parent = parent.parentElement) observer.observe(parent)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, { passive: true })
    measure()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure)
    }
  }, [area])

  return height
}
