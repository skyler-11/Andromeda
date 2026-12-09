import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ChartBarIcon, CommandLineIcon, ExclamationTriangleIcon, HomeIcon, ServerStackIcon } from '@heroicons/react/24/outline'

import { Tabs } from './Tabs.view'

const ICONS = [HomeIcon, ChartBarIcon, ExclamationTriangleIcon, ServerStackIcon, CommandLineIcon]
const TABS = ['Overview', 'Performance', 'Errors', 'Backups', 'Logs'].map((label, index) => ({
  id: label.toLowerCase(),
  label,
  icon: ICONS[index],
  content: <p>{label} panel</p>,
}))

/** jsdom has no layout: give every tab a width of 100px, side by side. */
function layOutTabs() {
  const tabOf = (element: HTMLElement) => element.getAttribute('role') === 'tab'
  const index = (element: HTMLElement) => Array.from(element.parentElement?.querySelectorAll('[role="tab"]') ?? []).indexOf(element)
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return tabOf(this) ? 100 : 0
  })
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
    return tabOf(this) ? index(this) * 104 : 0
  })
}

const indicator = () => document.querySelector<HTMLElement>('[data-tab-indicator]')

/** jsdom has no layout: a tab list `client` pixels wide holding `content` pixels of tabs, scrolled to `left`. */
function layout(list: HTMLElement, { client, content, left = 0 }: { client: number; content: number; left?: number }) {
  Object.defineProperty(list, 'clientWidth', { configurable: true, value: client })
  Object.defineProperty(list, 'scrollWidth', { configurable: true, value: content })
  Object.defineProperty(list, 'scrollLeft', { configurable: true, writable: true, value: left })
  fireEvent.scroll(list)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('tabs', () => {
  it('never shows a scrollbar, and cannot overflow vertically', () => {
    render(<Tabs label="Sections" tabs={TABS} />)
    const list = screen.getByRole('tablist', { name: 'Sections' })
    expect(list.className).toContain('scrollbar-none')
    expect(list.className).toContain('overflow-y-hidden')
    expect(list.className).toContain('overflow-x-auto')
    // The selected underline is drawn inside the tab, not by a border hanging below the list.
    for (const tab of screen.getAllByRole('tab')) expect(tab.className).not.toMatch(/(^|\s)-mb-px(\s|$)/)
  })

  it('fades the edges that hide tabs on narrow screens', () => {
    render(<Tabs label="Sections" tabs={TABS} />)
    const list = screen.getByRole('tablist', { name: 'Sections' })
    expect(list).not.toHaveAttribute('data-overflow')

    layout(list, { client: 300, content: 520 })
    expect(list).toHaveAttribute('data-overflow', 'end')
    expect(list.style.maskImage).toContain('transparent)')

    layout(list, { client: 300, content: 520, left: 100 })
    expect(list).toHaveAttribute('data-overflow', 'start end')

    layout(list, { client: 300, content: 520, left: 220 })
    expect(list).toHaveAttribute('data-overflow', 'start')

    layout(list, { client: 600, content: 600 })
    expect(list).not.toHaveAttribute('data-overflow')
    expect(list.style.maskImage).toBe('')
  })

  it('has tablist, tab and tabpanel roles, each tab with its icon and controlling its panel', () => {
    render(<Tabs label="Sections" tabs={TABS} />)
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Overview', 'Performance', 'Errors', 'Backups', 'Logs'])
    for (const tab of tabs) {
      const icon = tab.querySelector('svg')
      expect(icon).toHaveAttribute('aria-hidden', 'true')
    }
    const panel = screen.getByRole('tabpanel', { name: 'Overview' })
    expect(tabs[0]).toHaveAttribute('aria-controls', panel.id)
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(tabs[1]).toHaveAttribute('aria-selected', 'false')
    // Only the selected tab is in the tab order; the arrows reach the others.
    expect(tabs[0]).toHaveAttribute('tabindex', '0')
    expect(tabs[1]).toHaveAttribute('tabindex', '-1')
  })

  it('wraps with the arrow keys and jumps with Home and End', async () => {
    const onChange = vi.fn()
    render(<Tabs label="Sections" tabs={TABS} onChange={onChange} />)
    await userEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Logs' })).toHaveFocus()
    expect(screen.getByRole('tab', { name: 'Logs' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Logs' })).toHaveFocus()
    await userEvent.keyboard('{Home}')
    expect(screen.getByRole('tab', { name: 'Overview' })).toHaveFocus()
    expect(screen.getByText('Overview panel')).toBeInTheDocument()
    expect(onChange).toHaveBeenLastCalledWith(0)
  })

  it('slides the indicator to the selected tab, without sliding into its first place', async () => {
    layOutTabs()
    render(<Tabs label="Sections" tabs={TABS} />)
    const pill = indicator()
    expect(pill).toHaveAttribute('aria-hidden', 'true')
    expect(pill?.style.transform).toBe('translateX(0px)')
    expect(pill?.style.width).toBe('100px')
    expect(pill).not.toHaveAttribute('data-animate')
    // The sliding pill fills the selected tab; the tab itself stays clear.
    expect(screen.getByRole('tab', { name: 'Overview' }).className).not.toContain('data-selected:bg-accent-quiet')

    await userEvent.click(screen.getByRole('tab', { name: 'Errors' }))
    expect(pill?.style.transform).toBe('translateX(208px)')
    expect(pill).toHaveAttribute('data-animate', 'true')
    // Reduced motion: the pill jumps instead of sliding.
    expect(pill?.className).toContain('motion-reduce:transition-none')

    await userEvent.keyboard('{End}')
    expect(pill?.style.transform).toBe('translateX(416px)')
  })

  it('follows a controlled selection, and fills the selected tab itself before layout', () => {
    const { rerender } = render(<Tabs label="Sections" tabs={TABS} selectedIndex={1} />)
    expect(indicator()?.style.transform).toBe('')
    expect(screen.getByRole('tab', { name: 'Performance' }).className).toContain('data-selected:bg-accent-quiet')
    layOutTabs()
    rerender(<Tabs label="Sections" tabs={TABS} selectedIndex={3} />)
    expect(screen.getByRole('tab', { name: 'Backups' })).toHaveAttribute('aria-selected', 'true')
    expect(indicator()?.style.transform).toBe('translateX(312px)')
  })

  it('moves with the arrow keys and shows only the open panel', async () => {
    render(<Tabs label="Sections" tabs={TABS} />)
    expect(screen.getByText('Overview panel')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Overview' }))
    await userEvent.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Performance' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Performance panel')).toBeInTheDocument()
    expect(screen.queryByText('Overview panel')).not.toBeInTheDocument()
    await userEvent.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Logs' })).toHaveFocus()
  })
})
