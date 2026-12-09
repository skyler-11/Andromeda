import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useTheme } from '@/platform/ui/theme/theme.hook'
import { ThemeProvider } from '@/platform/ui/theme/ThemeProvider.view'

import { BarChart } from './Charts.view'

// jsdom has no canvas; the stand-ins show the chart type and first series colour.
vi.mock('chart.js', () => import('@/test/chartjs.mock'))
vi.mock('react-chartjs-2', () => import('@/test/chartjs.mock'))

const tokens = document.createElement('style')
tokens.textContent = ':root { --app-chart-1: #111111; } .dark { --app-chart-1: #222222; }'

afterEach(() => tokens.remove())

function LightButton() {
  const { setMode } = useTheme()
  return (
    <button type="button" onClick={() => setMode('light')}>
      Go light
    </button>
  )
}

describe('charts', () => {
  it('shows a placeholder, then the lazily loaded chart in token colours that follow the theme', async () => {
    document.head.append(tokens)
    render(
      <ThemeProvider>
        <LightButton />
        <BarChart title="Requests per month" series={[{ name: 'Requests', data: [1, 2] }]} categories={['Jan', 'Feb']} />
      </ThemeProvider>,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    // Dark is the default theme.
    expect(await screen.findByTestId('chart')).toHaveTextContent('bar #222222')
    expect(screen.getByRole('img', { name: 'Requests per month' })).toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Go light' }))
    expect(screen.getByTestId('chart')).toHaveTextContent('bar #111111')
  })
})
