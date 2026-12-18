import { useMemo, useState } from 'react'

import { FormError } from '@/platform/auth/form.view'
import { Alert, Badge, Button, Checkbox, CountSummary, DataTable, Pagination, Tabs, type Column } from '@/platform/ui'

import type { ImportDefinition, ImportPreview, PreviewRow } from './imports.api'
import { IMPORT_TEXT } from './imports.messages'

const TEXT = IMPORT_TEXT.review
const PAGE_SIZE = 25

type Props = {
  definition: ImportDefinition
  preview: ImportPreview
  saving: boolean
  error: unknown
  onSave: (skipInvalid: boolean) => void
  onBack: () => void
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

function RowPreview({ rows, columns }: { rows: PreviewRow[]; columns: Column<PreviewRow>[] }) {
  const [page, setPage] = useState(1)
  const start = (page - 1) * PAGE_SIZE
  return (
    <div className="space-y-3">
      <DataTable caption={TEXT.caption} columns={columns} rows={rows.slice(start, start + PAGE_SIZE)} rowKey={(row) => row.row} />
      <Pagination page={page} totalPages={Math.ceil(rows.length / PAGE_SIZE)} total={rows.length}
        itemLabel={TEXT.itemLabel} onPageChange={setPage} className="justify-between" />
    </div>
  )
}

export function ImportReview({ definition, preview, saving, error, onSave, onBack }: Props) {
  const invalid = preview.invalidRows
  const [skipInvalid, setSkipInvalid] = useState(false)
  const columns = useMemo(() => columnsOf(definition), [definition])
  const groups = useMemo(() => [
    { label: TEXT.all, rows: preview.rows },
    { label: TEXT.ok, rows: preview.rows.filter((row) => !row.problems.length) },
    { label: TEXT.problems, rows: preview.rows.filter((row) => row.problems.length > 0) },
  ], [preview])
  const canSave = preview.validRows > 0 && (invalid === 0 || skipInvalid)

  return (
    <div className="space-y-4">
      <div className="space-y-1 text-sm text-fg-muted wrap-anywhere">
        <p>{TEXT.file(preview.fileName, preview.sheet)}</p>
        {preview.ignoredHeaders.length > 0 && <p>{TEXT.ignored(preview.ignoredHeaders.join(', '))}</p>}
      </div>
      <CountSummary items={[
        { label: IMPORT_TEXT.total, count: preview.totalRows },
        { label: TEXT.ok, count: preview.validRows, tone: 'success' },
        { label: TEXT.problems, count: invalid, tone: invalid ? 'warning' : undefined },
      ]} />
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
      <Tabs label={TEXT.filter} defaultIndex={invalid ? 2 : 0} tabs={groups.map(({ label, rows }) => ({
        id: label,
        label: `${label} ${rows.length.toLocaleString()}`,
        disabled: rows.length === 0,
        content: <RowPreview rows={rows} columns={columns} />,
      }))} />
      {invalid > 0 && preview.validRows > 0 && (
        <Checkbox
          label={TEXT.skip(invalid)}
          description={TEXT.skipHint}
          checked={skipInvalid}
          disabled={saving}
          onChange={(event) => setSkipInvalid(event.target.checked)}
        />
      )}
      <FormError error={error} />
      <div className="flex flex-wrap justify-between gap-3 border-t border-border pt-4">
        <Button variant="outline" disabled={saving} onClick={onBack}>{TEXT.back}</Button>
        <Button disabled={!canSave} loading={saving} onClick={() => onSave(skipInvalid)}>
          {TEXT.import(preview.validRows)}
        </Button>
      </div>
    </div>
  )
}
