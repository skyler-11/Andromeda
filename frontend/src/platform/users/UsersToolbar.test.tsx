import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { DEFAULT_USER_QUERY } from './users.params'
import { UsersToolbar } from './UsersToolbar.view'

afterEach(() => vi.useRealTimers())

describe('user search', () => {
  it('debounces typing, clears immediately, and does not change restored address filters', () => {
    vi.useFakeTimers()
    const change = vi.fn()
    const props = {
      query: DEFAULT_USER_QUERY,
      canFilterRole: true,
      onChange: change,
      onClear: vi.fn(),
      exporting: false,
      onExport: vi.fn(),
      disabled: false,
    }
    const { rerender } = render(<UsersToolbar {...props} />)
    const input = screen.getByRole('searchbox', { name: 'Search users' })
    fireEvent.change(input, { target: { value: 'al' } })
    act(() => vi.advanceTimersByTime(200))
    fireEvent.change(input, { target: { value: 'alex' } })
    act(() => vi.advanceTimersByTime(299))
    expect(change).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(change).toHaveBeenCalledOnce()
    expect(change).toHaveBeenLastCalledWith({ search: 'alex' })

    rerender(<UsersToolbar {...props} query={{ ...DEFAULT_USER_QUERY, search: 'alex' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(change).toHaveBeenLastCalledWith({ search: '' })
    change.mockClear()

    rerender(<UsersToolbar {...props} query={{ ...DEFAULT_USER_QUERY, search: 'bea', page: 2 }} />)
    expect(input).toHaveValue('bea')
    act(() => vi.advanceTimersByTime(300))
    expect(change).not.toHaveBeenCalled()
  })
})
