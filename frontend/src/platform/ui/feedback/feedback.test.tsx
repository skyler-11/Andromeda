import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { ConfirmProvider } from './ConfirmDialog.view'
import { useConfirm } from './confirm.hook'
import { ErrorBoundary } from './ErrorBoundary.view'
import { ToastProvider } from './ToastProvider.view'
import { TOAST_EXIT_MS, useToast } from './toast.hook'

function ToastButtons() {
  const toast = useToast()
  return (
    <>
      <button type="button" onClick={() => toast.success('Saved.')}>
        Save
      </button>
      <button type="button" onClick={() => toast.error('Failed.')}>
        Fail
      </button>
    </>
  )
}

describe('toasts', () => {
  it('announces in live regions, auto-dismisses success but keeps errors until dismissed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(
      <ToastProvider>
        <ToastButtons />
      </ToastProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Save' }))
    await user.click(screen.getByRole('button', { name: 'Fail' }))
    expect(screen.getByText('Saved.').closest('[aria-live]')).toHaveAttribute('aria-live', 'polite')
    expect(screen.getByText('Failed.').closest('[aria-live]')).toHaveAttribute('aria-live', 'assertive')

    act(() => vi.advanceTimersByTime(6000))
    expect(screen.queryByText('Saved.')).not.toBeInTheDocument()
    expect(screen.getByText('Failed.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Dismiss notification' }))
    // It plays its exit animation, then leaves.
    expect(screen.getByText('Failed.').closest('.animate-toast-out')).not.toBeNull()
    act(() => vi.advanceTimersByTime(TOAST_EXIT_MS))
    expect(screen.queryByText('Failed.')).not.toBeInTheDocument()
    vi.useRealTimers()
  })

  it('shows the reference of a failed request with a copy button', async () => {
    const user = userEvent.setup()
    function Failing() {
      const toast = useToast()
      return (
        <button type="button" onClick={() => toast.error('Could not save.', { reference: '4f1c2a9e7d3b4c51' })}>
          Fail with reference
        </button>
      )
    }
    render(
      <ToastProvider>
        <Failing />
      </ToastProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Fail with reference' }))
    const toast = screen.getByText('Could not save.').closest('[aria-live]') as HTMLElement
    expect(toast).toHaveTextContent(/Reference:\s*4f1c2a9e…/)
    await user.click(screen.getByRole('button', { name: 'Copy reference 4f1c2a9e7d3b4c51' }))
    expect(await navigator.clipboard.readText()).toBe('4f1c2a9e7d3b4c51')
  })
})

function ConfirmProbe() {
  const confirm = useConfirm()
  const [answer, setAnswer] = useState('none')
  return (
    <>
      <button
        type="button"
        onClick={async () => setAnswer(String(await confirm({ title: 'Delete record?', confirmLabel: 'Delete', tone: 'danger' })))}
      >
        Delete record
      </button>
      <p>Answer: {answer}</p>
    </>
  )
}

describe('useConfirm', () => {
  it.each([
    ['Delete', 'true'],
    ['Cancel', 'false'],
  ])('resolves when the user presses %s', async (button, expected) => {
    render(
      <ConfirmProvider>
        <ConfirmProbe />
      </ConfirmProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Delete record' }))
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete record?' })
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus()
    expect(dialog).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: button }))
    expect(await screen.findByText(`Answer: ${expected}`)).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('resolves false on Escape', async () => {
    render(
      <ConfirmProvider>
        <ConfirmProbe />
      </ConfirmProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Delete record' }))
    await screen.findByRole('alertdialog')
    await userEvent.keyboard('{Escape}')
    expect(await screen.findByText('Answer: false')).toBeInTheDocument()
  })
})

// Read at render time, so a reset re-renders the same element with the fault fixed.
const fault = { active: true }

function Bomb() {
  if (fault.active) throw new Error('boom')
  return <p>Content works</p>
}

describe('ErrorBoundary', () => {
  it('shows the fallback for a crashed child and renders it again after reset', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    fault.active = true
    function Harness() {
      return (
        <ErrorBoundary
          fallback={({ error, reset }) => (
            <div>
              <p>Failed: {error.message}</p>
              <button
                type="button"
                onClick={() => {
                  fault.active = false
                  reset()
                }}
              >
                Try again
              </button>
            </div>
          )}
        >
          <Bomb />
        </ErrorBoundary>
      )
    }
    render(<Harness />)
    expect(screen.getByText('Failed: boom')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(screen.getByText('Content works')).toBeInTheDocument())
  })
})
