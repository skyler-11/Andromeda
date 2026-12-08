import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { DataTable, type Column, type SortState } from './DataTable.view'
import { Pagination } from './Pagination.view'

type Row = { id: number; name: string; amount: number }

const ROWS: Row[] = [
  { id: 1, name: 'Bravo', amount: 30 },
  { id: 2, name: 'Alpha', amount: 200 },
  { id: 3, name: 'Charlie', amount: 5 },
]

const COLUMNS: Column<Row>[] = [
  { key: 'name', header: 'Name', rowHeader: true, sortable: true, sortValue: (row) => row.name, cell: (row) => row.name },
  { key: 'amount', header: 'Amount', sortable: true, sortValue: (row) => row.amount, cell: (row) => String(row.amount) },
]

const rowNames = () =>
  screen
    .getAllByRole('rowheader')
    .map((cell) => cell.textContent)

describe('DataTable', () => {
  it('sorts client-side and reports the direction with aria-sort', async () => {
    render(<DataTable caption="Items" columns={COLUMNS} rows={ROWS} rowKey={(row) => row.id} />)
    const nameHeader = screen.getByRole('columnheader', { name: 'Name' })
    expect(nameHeader).not.toHaveAttribute('aria-sort')
    expect(rowNames()).toEqual(['Bravo', 'Alpha', 'Charlie'])

    await userEvent.click(within(nameHeader).getByRole('button', { name: 'Name' }))
    expect(nameHeader).toHaveAttribute('aria-sort', 'ascending')
    expect(rowNames()).toEqual(['Alpha', 'Bravo', 'Charlie'])

    await userEvent.click(within(nameHeader).getByRole('button', { name: 'Name' }))
    expect(nameHeader).toHaveAttribute('aria-sort', 'descending')
    expect(rowNames()).toEqual(['Charlie', 'Bravo', 'Alpha'])

    await userEvent.click(screen.getByRole('button', { name: 'Amount' }))
    expect(screen.getByRole('columnheader', { name: 'Amount' })).toHaveAttribute('aria-sort', 'ascending')
    expect(nameHeader).not.toHaveAttribute('aria-sort')
    expect(rowNames()).toEqual(['Charlie', 'Bravo', 'Alpha'])
  })

  it('leaves row order to the server when sorting is controlled', async () => {
    const onSortChange = vi.fn()
    function Controlled() {
      const [sort, setSort] = useState<SortState | null>(null)
      return (
        <DataTable
          caption="Items"
          columns={COLUMNS}
          rows={ROWS}
          rowKey={(row) => row.id}
          sort={sort}
          onSortChange={(next) => {
            onSortChange(next)
            setSort(next)
          }}
        />
      )
    }
    render(<Controlled />)
    await userEvent.click(screen.getByRole('button', { name: 'Amount' }))
    expect(onSortChange).toHaveBeenCalledWith({ key: 'amount', direction: 'ascending' })
    expect(screen.getByRole('columnheader', { name: 'Amount' })).toHaveAttribute('aria-sort', 'ascending')
    expect(rowNames()).toEqual(['Bravo', 'Alpha', 'Charlie'])
  })

  it('shows loading, empty and row actions', () => {
    const { rerender } = render(
      <DataTable caption="Items" columns={COLUMNS} rows={[]} rowKey={(row) => row.id} loading loadingLabel="Loading items…" />,
    )
    expect(screen.getByRole('status')).toHaveTextContent('Loading items…')
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true')

    rerender(<DataTable caption="Items" columns={COLUMNS} rows={[]} rowKey={(row) => row.id} empty="Nothing here." />)
    expect(screen.getByText('Nothing here.')).toBeInTheDocument()

    rerender(
      <DataTable
        caption="Items"
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        actions={(row) => <button type="button">Open {row.name}</button>}
      />,
    )
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument()
    expect(within(screen.getByRole('row', { name: /Alpha/ })).getByRole('button', { name: 'Open Alpha' })).toBeInTheDocument()
  })
})

describe('Pagination', () => {
  it('summarises the page and moves within bounds', async () => {
    const onPageChange = vi.fn()
    const { rerender } = render(
      <Pagination page={1} totalPages={3} total={51} itemLabel={{ one: 'item', other: 'items' }} onPageChange={onPageChange} />,
    )
    expect(screen.getByRole('navigation', { name: 'Pagination' })).toHaveTextContent('Page 1 of 3 - 51 items')
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(onPageChange).toHaveBeenLastCalledWith(2)

    rerender(<Pagination page={3} totalPages={3} onPageChange={onPageChange} />)
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    await userEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(onPageChange).toHaveBeenLastCalledWith(2)

    rerender(<Pagination page={5} totalPages={9} maxPage={5} onPageChange={onPageChange} />)
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  })
})
