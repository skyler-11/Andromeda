import { Tab, TabGroup, TabList, TabPanel, TabPanels } from '@headlessui/react'
import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'

export type TabItem = { id: string; label: ReactNode; content: ReactNode; disabled?: boolean }

type TabsProps = {
  tabs: readonly TabItem[]
  /** Accessible name of the tab list. */
  label: string
  selectedIndex?: number
  defaultIndex?: number
  onChange?: (index: number) => void
  className?: string
}

type Overflow = { start: boolean; end: boolean }

const FADE = '28px'

/** Which ends of a horizontally scrolling element hide content. */
function overflowOf(element: HTMLElement): Overflow {
  const max = element.scrollWidth - element.clientWidth
  return { start: element.scrollLeft > 1, end: max - element.scrollLeft > 1 }
}

/** Fade the edges that hide tabs, so the list reads as scrollable without a scrollbar. */
function fadeMask({ start, end }: Overflow): CSSProperties | undefined {
  if (!start && !end) return undefined
  const mask = `linear-gradient(to right, ${start ? 'transparent' : '#000'}, #000 ${FADE}, #000 calc(100% - ${FADE}), ${end ? 'transparent' : '#000'})`
  return { maskImage: mask, WebkitMaskImage: mask }
}

/** Tracks overflow of the tab list on scroll and resize. */
function useOverflow(): [(element: HTMLElement | null) => void, Overflow] {
  const [element, setElement] = useState<HTMLElement | null>(null)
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
  return [setElement, overflow]
}

/**
 * Underlined tabs. Arrow keys move between tabs; Home/End jump to the first/last. The list never
 * shows a scrollbar: on narrow screens it scrolls sideways (swipe, or the arrow keys, which bring
 * the focused tab into view) with faded edges where tabs are hidden.
 */
export function Tabs({ tabs, label, selectedIndex, defaultIndex, onChange, className }: TabsProps) {
  const [listRef, overflow] = useOverflow()
  return (
    <TabGroup selectedIndex={selectedIndex} defaultIndex={defaultIndex} onChange={onChange} className={className}>
      <div className="border-b border-border">
        <TabList
          ref={listRef}
          aria-label={label}
          data-overflow={[overflow.start && 'start', overflow.end && 'end'].filter(Boolean).join(' ') || undefined}
          style={fadeMask(overflow)}
          className="scrollbar-none -mx-1 flex gap-1 overflow-x-auto overflow-y-hidden overscroll-x-contain px-1"
        >
          {tabs.map((tab) => (
            <Tab
              key={tab.id}
              disabled={tab.disabled}
              className={cn(
                'relative shrink-0 rounded-t-md px-3 pt-2 pb-2.5 text-sm font-medium whitespace-nowrap text-fg-muted transition-colors',
                'hover:text-fg data-disabled:opacity-50 data-selected:text-fg',
                // The underline sits inside the tab, so nothing overflows the list vertically.
                'after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent data-selected:after:bg-action-edge',
                'focus-visible:outline-offset-[-2px]',
              )}
            >
              {tab.label}
            </Tab>
          ))}
        </TabList>
      </div>
      <TabPanels className="pt-6">
        {tabs.map((tab) => (
          <TabPanel key={tab.id} className="focus-visible:outline-offset-4">
            {tab.content}
          </TabPanel>
        ))}
      </TabPanels>
    </TabGroup>
  )
}
