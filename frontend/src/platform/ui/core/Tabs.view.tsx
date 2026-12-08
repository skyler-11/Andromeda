import { Tab, TabGroup, TabList, TabPanel, TabPanels } from '@headlessui/react'
import type { ReactNode } from 'react'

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

/** Arrow keys move between tabs; Home/End jump to the first/last. */
export function Tabs({ tabs, label, selectedIndex, defaultIndex, onChange, className }: TabsProps) {
  return (
    <TabGroup selectedIndex={selectedIndex} defaultIndex={defaultIndex} onChange={onChange} className={className}>
      <TabList aria-label={label} className="flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map((tab) => (
          <Tab
            key={tab.id}
            disabled={tab.disabled}
            className={cn(
              '-mb-px border-b-2 border-transparent px-4 py-2 text-sm font-medium whitespace-nowrap text-fg-muted',
              'transition-colors hover:text-fg data-selected:border-action-edge data-selected:text-fg data-disabled:opacity-50',
            )}
          >
            {tab.label}
          </Tab>
        ))}
      </TabList>
      <TabPanels className="pt-4">
        {tabs.map((tab) => (
          <TabPanel key={tab.id}>{tab.content}</TabPanel>
        ))}
      </TabPanels>
    </TabGroup>
  )
}
