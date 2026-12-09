import { Tab, TabGroup, TabList, TabPanel, TabPanels } from '@headlessui/react'
import { useState, type ReactNode } from 'react'

import { cn } from '@/platform/ui/cn'
import type { IconComponent } from '@/platform/ui/icon'

import { fadeMask, useIndicator, useOverflow } from './tabs.hook'

export type TabItem = {
  id: string
  label: ReactNode
  content: ReactNode
  /** Shown before the label; every tab of a list should have one, or none. */
  icon?: IconComponent
  disabled?: boolean
}

type TabsProps = {
  tabs: readonly TabItem[]
  /** Accessible name of the tab list. */
  label: string
  selectedIndex?: number
  defaultIndex?: number
  onChange?: (index: number) => void
  className?: string
}

/**
 * Pill tabs in a rounded container. The selected tab is a soft accent pill with the accent icon
 * and text; the pill slides between tabs (no slide under reduced motion). Headless UI supplies the
 * tablist/tab/tabpanel roles and keys: arrows move (and wrap), Home/End jump to the first/last.
 * The list never shows a scrollbar: on narrow screens it scrolls sideways with faded edges.
 */
export function Tabs({ tabs, label, selectedIndex, defaultIndex = 0, onChange, className }: TabsProps) {
  const [list, setList] = useState<HTMLElement | null>(null)
  const [internal, setInternal] = useState(defaultIndex)
  const selected = selectedIndex ?? internal
  const overflow = useOverflow(list)
  const indicator = useIndicator(list, selected)

  function change(index: number) {
    setInternal(index)
    onChange?.(index)
  }

  return (
    <TabGroup selectedIndex={selected} onChange={change} className={className}>
      <div className="max-w-full rounded-lg border border-border bg-surface p-1 sm:inline-flex">
        <TabList
          ref={setList}
          aria-label={label}
          data-overflow={[overflow.start && 'start', overflow.end && 'end'].filter(Boolean).join(' ') || undefined}
          style={fadeMask(overflow)}
          className="scrollbar-none relative isolate flex min-w-0 gap-1 overflow-x-auto overflow-y-hidden overscroll-x-contain"
        >
          <span
            aria-hidden="true"
            data-tab-indicator=""
            data-animate={indicator?.animate || undefined}
            // Position from layout, set through the CSSOM (allowed by the CSP).
            style={indicator ? { transform: `translateX(${indicator.left}px)`, width: `${indicator.width}px` } : undefined}
            className={cn(
              'pointer-events-none absolute inset-y-0 left-0 -z-10 rounded-md bg-accent-quiet ring-1 ring-accent-hairline ring-inset',
              indicator ? 'opacity-100' : 'opacity-0',
              indicator?.animate && 'transition-[transform,width] duration-standard ease-standard motion-reduce:transition-none',
            )}
          />
          {tabs.map((tab) => {
            const Icon = tab.icon
            return (
              <Tab
                key={tab.id}
                disabled={tab.disabled}
                className={cn(
                  'group inline-flex h-control shrink-0 items-center gap-2 rounded-md px-3 text-sm font-medium whitespace-nowrap text-fg-muted transition-colors',
                  'hover:text-fg data-disabled:opacity-50 data-selected:text-accent',
                  // Until the sliding pill has been placed (first paint, no layout), the tab draws its own.
                  !indicator && 'data-selected:bg-accent-quiet data-selected:ring-1 data-selected:ring-accent-hairline data-selected:ring-inset',
                  'focus-visible:outline-offset-[-2px]',
                )}
              >
                {Icon && (
                  <Icon
                    aria-hidden="true"
                    className="size-4 shrink-0 transition-colors group-data-hover:text-gold group-data-selected:text-accent!"
                  />
                )}
                {tab.label}
              </Tab>
            )
          })}
        </TabList>
      </div>
      <TabPanels className="pt-section">
        {tabs.map((tab) => (
          <TabPanel key={tab.id} className="focus-visible:outline-offset-4">
            {tab.content}
          </TabPanel>
        ))}
      </TabPanels>
    </TabGroup>
  )
}
