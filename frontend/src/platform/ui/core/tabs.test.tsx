import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Tabs } from './Tabs.view'

const TABS = ['Overview', 'Performance', 'Errors', 'Backups', 'Logs'].map((label) => ({ id: label.toLowerCase(), label, content: <p>{label} panel</p> }))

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
