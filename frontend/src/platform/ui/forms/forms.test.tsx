import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { Field } from './Field.view'
import { Input } from './Input.view'
import { SearchInput } from './SearchInput.view'
import { Select } from './Select.view'

describe('Field', () => {
  it('labels the control and describes it with the hint and error', () => {
    render(
      <Field label="Email" hint="We never share it." error="Enter a valid email address." required>
        <Input />
      </Field>,
    )
    const input = screen.getByRole('textbox', { name: 'Email' })
    expect(input).toBeRequired()
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription('We never share it. Enter a valid email address.')
  })

  it('leaves a valid control unmarked and keeps caller ids and descriptions', () => {
    render(
      <>
        <p id="extra">Extra help</p>
        <Field label="Department" id="dept">
          <Select aria-describedby="extra" options={[{ value: 'ops', label: 'Operations' }]} />
        </Field>
      </>,
    )
    const select = screen.getByRole('combobox', { name: 'Department' })
    expect(select).toHaveAttribute('id', 'dept')
    expect(select).not.toHaveAttribute('aria-invalid')
    expect(select).toHaveAccessibleDescription('Extra help')
  })
})

describe('SearchInput', () => {
  it('searches after typing pauses and immediately when cleared', async () => {
    const onSearch = vi.fn()
    function Harness() {
      const [value, setValue] = useState('')
      return (
        <Field label="Search">
          <SearchInput value={value} onChange={setValue} onSearch={onSearch} debounceMs={50} />
        </Field>
      )
    }
    render(<Harness />)
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'alp')
    await vi.waitFor(() => expect(onSearch).toHaveBeenCalledWith('alp'))
    expect(onSearch).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(onSearch).toHaveBeenLastCalledWith('')
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('')
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveFocus()
  })
})
