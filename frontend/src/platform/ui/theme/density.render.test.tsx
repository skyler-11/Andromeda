import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { PencilIcon } from '@heroicons/react/20/solid'
import { render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { Card, CardBody } from '@/platform/ui/core/Card.view'
import { DataTable } from '@/platform/ui/data-display/DataTable.view'

import { applyDensity } from './density'

// The density blocks of tokens.css (jsdom cannot parse the Tailwind directives around them).
const css = readFileSync(resolve('src/platform/ui/theme/tokens.css'), 'utf8')
const densityBlocks = [...css.matchAll(/(:root|\[data-density='compact'\])\s*\{(\s*--density-[^}]*)\}/g)].map((match) => match[0]).join('\n')

describe('density in rendered components', () => {
  afterEach(() => {
    document.head.querySelectorAll('style[data-test-density]').forEach((style) => style.remove())
    applyDensity('comfortable')
  })

  it('switches the tokens the components size themselves with', () => {
    const style = document.createElement('style')
    style.dataset.testDensity = ''
    style.textContent = densityBlocks
    document.head.append(style)
    const read = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

    applyDensity('comfortable')
    expect([read('--density-row'), read('--density-control-sm'), read('--density-card')]).toEqual(['44px', '32px', '20px'])
    applyDensity('compact')
    expect([read('--density-row'), read('--density-control-sm'), read('--density-card')]).toEqual(['36px', '28px', '16px'])
  })

  it('builds table rows, cells, row actions and cards from the density utilities', () => {
    render(
      <>
        <DataTable
          caption="People"
          columns={[{ key: 'name', header: 'Name', cell: (row: { id: number; name: string }) => row.name }]}
          rows={[{ id: 1, name: 'Ada' }]}
          rowKey={(row) => row.id}
          rowActions={() => [{ label: 'Edit', icon: PencilIcon, onSelect: () => undefined }]}
        />
        <Card>
          <CardBody>Body</CardBody>
        </Card>
      </>,
    )
    const row = screen.getByRole('row', { name: /Ada/ })
    expect(row).toHaveClass('h-row')
    expect(within(row).getByRole('cell', { name: 'Ada' })).toHaveClass('px-cell-x', 'py-cell-y')
    expect(within(row).getByRole('button', { name: /Edit/ }).className).toContain('size-control-sm')
    expect(screen.getByText('Body')).toHaveClass('p-card')
  })
})
