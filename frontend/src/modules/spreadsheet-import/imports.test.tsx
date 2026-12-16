import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { describe, expect, it } from 'vitest'

import { envelope, errorResponse, stubApi } from '@/test/api'
import { renderPage } from '@/test/render'

import type { ImportDefinition, ImportPreview } from './imports.api'
import { SpreadsheetImportPage } from './SpreadsheetImport.view'

const BASE = '/api/v1/imports/people'

const definition: ImportDefinition = {
  key: 'people',
  title: 'People',
  returnPath: '/people',
  maxRows: 5000,
  maxFileBytes: 5 * 1024 * 1024,
  columns: [
    { key: 'name', header: 'Name', required: true, hint: '' },
    { key: 'team', header: 'Team', required: false, hint: 'Optional team code' },
  ],
}

const preview: ImportPreview = {
  fileName: 'people.xlsx',
  sheet: 'Sheet1',
  sha256: 'a'.repeat(64),
  totalRows: 2,
  validRows: 1,
  invalidRows: 1,
  ignoredHeaders: ['Notes'],
  rows: [
    { row: 2, values: { name: 'Ada', team: 'ops' }, problems: [] },
    { row: 3, values: { name: '', team: 'ops' }, problems: [{ column: 'name', message: 'This value is required.' }] },
  ],
}

const workbook = () => new File(['xlsx'], 'people.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })

function renderImport() {
  renderPage(
    <Routes>
      <Route path="/imports/:key" element={<SpreadsheetImportPage />} />
    </Routes>,
    {},
    { at: '/imports/people' },
  )
}

async function chooseFile() {
  await userEvent.upload(await screen.findByLabelText('Excel workbook (.xlsx)'), workbook())
}

describe('Spreadsheet import page', () => {
  it('shows the columns to prepare, then the checked rows with their problems', async () => {
    stubApi({ [BASE]: envelope(definition), [`${BASE}/preview`]: envelope(preview) })
    renderImport()

    expect(await screen.findByRole('heading', { name: 'Import people' })).toBeInTheDocument()
    expect(document.title).toMatch(/^Import people/)
    expect(screen.getByText('Optional team code')).toBeInTheDocument()

    await chooseFile()
    expect(await screen.findByText(/1 of 2 rows have problems/)).toBeInTheDocument()
    expect(screen.getByText('Ignored columns: Notes')).toBeInTheDocument()
    // Only the problem rows are listed at first.
    expect(screen.getByRole('row', { name: /3/ })).toHaveTextContent('Name: This value is required.')
    expect(screen.queryByRole('row', { name: /Ada/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Show only rows with problems'))
    expect(screen.getByRole('row', { name: /Ada/ })).toHaveTextContent('Ready')
  })

  it('imports only after the rows with problems are skipped, sending the checksum', async () => {
    let form = ''
    stubApi({
      [BASE]: envelope(definition),
      [`${BASE}/preview`]: envelope(preview),
      [`${BASE}/commit`]: async (request) => {
        // jsdom's File breaks undici's multipart handling, so the form text is checked instead.
        form = await request.text()
        return envelope({ saved: 1, skipped: 1 }, 'Imported 1 people')
      },
    })
    renderImport()
    await chooseFile()

    const importButton = await screen.findByRole('button', { name: 'Import 1 row' })
    expect(importButton).toBeDisabled()
    await userEvent.click(screen.getByLabelText(/Skip the 1 row with problems/))
    await userEvent.click(importButton)

    expect(await screen.findByText('Imported 1 people')).toBeInTheDocument()
    expect(screen.getByText('1 row with problems skipped.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Done' })).toHaveAttribute('href', '/people')
    expect(form).toMatch(new RegExp(`name="sha256"\\r\\n\\r\\n${preview.sha256}\\r\\n`))
    expect(form).toMatch(/name="skipInvalid"\r\n\r\ntrue\r\n/)
    expect(form).toContain('name="file"')
  })

  it('checks the file again when it changed after the check', async () => {
    let previews = 0
    stubApi({
      [BASE]: envelope(definition),
      [`${BASE}/preview`]: () => {
        previews += 1
        return envelope({ ...preview, invalidRows: 0, validRows: 2, rows: [preview.rows[0]], sha256: String(previews).repeat(64) })
      },
      [`${BASE}/commit`]: errorResponse(409, 'IMPORT_FILE_CHANGED', 'The file changed'),
    })
    renderImport()
    await chooseFile()

    await userEvent.click(await screen.findByRole('button', { name: 'Import 2 rows' }))
    expect(await screen.findByText(/it was checked again/)).toBeInTheDocument()
    await waitFor(() => expect(previews).toBe(2))
    expect(screen.queryByText('The file changed')).not.toBeInTheDocument()
  })

  it('shows the server error for an import the user may not use', async () => {
    stubApi({ [BASE]: errorResponse(403, 'FORBIDDEN', 'You do not have permission') })
    renderImport()

    expect(await screen.findByText('You do not have permission')).toBeInTheDocument()
  })
})
