import { useMemo, useState } from 'react'

import { FormError } from '@/platform/auth/form.view'
import { Alert, Badge, Button, Checkbox, DataTable, type Column } from '@/platform/ui'

import type { ImportDefinition, ImportPreview, PreviewRow } from './imports.api'
import { IMPORT_TEXT } from './imports.messages'

const TEXT = IMPORT_TEXT.review
// Enough to see the pattern of problems; the whole file is still checked and imported.
const SHOWN_ROWS = 200

type Props = {
  definition: ImportDefinition
  preview: ImportPreview
  saving: boolean
  error: unknown
  onSave: (skipInvalid: boolean) => void
}

function columnsOf(definition: ImportDefinition): Column<PreviewRow>[] {
  const headers = new Map(definition.columns.map((column) => [column.key, column.header]))
  return [
    { key: 'row', header: TEXT.row, rowHeader: true, className: 'tabular-nums', cell: (row) => row.row },
    ...definition.columns.map(
      (column): Column<PreviewRow> => ({
        key: column.key,
        header: column.header,
        className: 'max-w-64 truncate',
        cell: (row) => String(row.values[column.key] ?? ''),
      }),
    ),
    {
      key: 'problems',
      header: TEXT.problems,
      cell: (row) =>
        row.problems.length === 0 ? (
          <Badge dot tone="success">
            {TEXT.ok}
          </Badge>
        ) : (
          <ul className="space-y-0.5 text-danger-soft-fg">
            {row.problems.map((problem, index) => (
              <li key={index}>{problem.column ? `${headers.get(problem.column) ?? problem.column}: ${problem.message}` : problem.message}</li>
            ))}
          </ul>
        ),
    },
  ]
}

/** Result of the check: a summary, the rows (problems first) and the import action. */
export function ImportReview({ definition, preview, saving, error, onSave }: Props) {
  const invalid = preview.invalidRows
  const [onlyProblems, setOnlyProblems] = useState(invalid > 0)
  const [skipInvalid, setSkipInvalid] = useState(false)
  const columns = useMemo(() => columnsOf(definition), [definition])
  const rows = onlyProblems ? preview.rows.filter((row) => row.problems.length > 0) : preview.rows
  const shown = rows.slice(0, SHOWN_ROWS)
  const canSave = preview.validRows > 0 && (invalid === 0 || skipInvalid)

  return (
    <div className="space-y-4">
      {preview.validRows === 0 ? (
        <Alert tone="danger" role="status">
          {TEXT.noneValid}
        </Alert>
      ) : invalid > 0 ? (
        <Alert tone="warning" role="status">
          {TEXT.someInvalid(invalid, preview.totalRows)}
        </Alert>
      ) : (
        <Alert tone="success" role="status">
          {TEXT.allValid(preview.totalRows)}
        </Alert>
      )}
      <div className="space-y-1 text-sm text-fg-muted">
        <p>{TEXT.file(preview.fileName, preview.sheet)}</p>
        {preview.ignoredHeaders.length > 0 && <p>{TEXT.ignored(preview.ignoredHeaders.join(', '))}</p>}
      </div>
      {invalid > 0 && <Checkbox label={TEXT.onlyProblems} checked={onlyProblems} onChange={(event) => setOnlyProblems(event.target.checked)} />}
      <DataTable caption={TEXT.caption} columns={columns} rows={shown} rowKey={(row) => row.row} />
      {rows.length > SHOWN_ROWS && <p className="text-sm text-fg-muted">{TEXT.shown(SHOWN_ROWS, rows.length)}</p>}
      {invalid > 0 && preview.validRows > 0 && (
        <Checkbox
          label={TEXT.skip(invalid)}
          description={TEXT.skipHint}
          checked={skipInvalid}
          onChange={(event) => setSkipInvalid(event.target.checked)}
        />
      )}
      <FormError error={error} />
      <Button disabled={!canSave} loading={saving} onClick={() => onSave(skipInvalid)}>
        {TEXT.import(preview.validRows)}
      </Button>
    </div>
  )
}
