import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'

import { UiProvider } from '@/platform/ui/UiProvider.view'

import { Gallery } from './Gallery.view'
import { VIRTUAL_SAMPLE_ROWS } from './virtual.view'

// jsdom has no canvas.
vi.mock('chart.js', () => import('@/test/chartjs.mock'))
vi.mock('react-chartjs-2', () => import('@/test/chartjs.mock'))

function renderGallery() {
  const router = createMemoryRouter([{ path: '/dev/ui', element: <Gallery /> }], { initialEntries: ['/dev/ui'] })
  render(
    <UiProvider>
      <RouterProvider router={router} />
    </UiProvider>,
  )
}

// The gallery is how developers discover the kit; it must render every sample without errors.
describe('component gallery', () => {
  it('renders every section in both themes and drives the overlays', { timeout: 15000 }, async () => {
    renderGallery()
    expect(screen.getByRole('heading', { name: 'Component gallery' })).toBeInTheDocument()
    expect(screen.getAllByText(/^(light|dark) theme$/)).toHaveLength(6)
    // The chart chunk is imported lazily; under a loaded parallel run that can exceed the 1 s default.
    expect(await screen.findAllByTestId('chart', {}, { timeout: 5000 })).toHaveLength(4)

    await userEvent.click(screen.getByRole('button', { name: 'Success toast' }))
    expect(await screen.findByText('Saved successfully.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Confirm dialog' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Confirmed')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Session warning' }))
    expect(await screen.findByRole('alertdialog', { name: 'Your session is about to expire' })).toHaveTextContent('1:35')
    expect(screen.getByRole('button', { name: 'Stay signed in' })).toHaveFocus()
  })

  it('virtualises a 10,000-row table but reports its real size', () => {
    // jsdom has no layout: give scroll areas the height of the sample's 28rem.
    const height = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(448)
    renderGallery()
    const table = screen.getByRole('table', { name: /Virtualised requests/ })
    expect(table).toHaveAttribute('aria-rowcount', String(VIRTUAL_SAMPLE_ROWS + 1))
    expect(table).toHaveAccessibleName('Virtualised requests (10,000 rows)')
    const rendered = within(table).getAllByRole('row')
    // A screenful plus overscan, not 10,000.
    expect(rendered.length).toBeGreaterThan(5)
    expect(rendered.length).toBeLessThan(60)
    expect(rendered[1]).toHaveAttribute('aria-rowindex', '2')
    // The scroll area is a named, focusable region, so keyboard users can scroll it.
    const region = screen.getByRole('region', { name: /Virtualised requests/ })
    expect(region).toHaveAttribute('tabindex', '0')
    height.mockRestore()
  })
})
