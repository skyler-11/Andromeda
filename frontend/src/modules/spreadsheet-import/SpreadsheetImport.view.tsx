import { ArrowDownTrayIcon } from '@heroicons/react/20/solid'
import { useParams } from 'react-router'

import { downloadFile } from '@/platform/api/download'
import { FormError } from '@/platform/auth/form.view'
import { useDocumentTitle } from '@/platform/layout/documentTitle.hook'
import { Loading } from '@/platform/pages/pages.view'
import { Alert, Badge, Breadcrumb, Button, ButtonLink, Card, CardBody, CardHeader, PageHeader, Spinner } from '@/platform/ui'

import { FilePicker } from './FilePicker.view'
import { templateUrl, type ImportDefinition } from './imports.api'
import { useImportDefinition, useImportFlow } from './imports.hook'
import { IMPORT_TEXT } from './imports.messages'
import { ImportReview } from './ImportReview.view'

const TEXT = IMPORT_TEXT

function megabytes(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))} MB`
}

function Columns({ definition }: { definition: ImportDefinition }) {
  return (
    <ul className="divide-y divide-border rounded-md border border-border text-sm">
      {definition.columns.map((column) => (
        <li key={column.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
          <span className="font-medium text-fg">{column.header}</span>
          {column.required && <Badge tone="info">{TEXT.prepare.required}</Badge>}
          {column.hint && <span className="text-fg-muted">{column.hint}</span>}
        </li>
      ))}
    </ul>
  )
}

function ImportSteps({ importKey, definition }: { importKey: string; definition: ImportDefinition }) {
  const flow = useImportFlow(importKey)
  const back = definition.returnPath ?? '/'

  if (flow.result) {
    return (
      <Card>
        <CardBody className="space-y-4">
          <Alert tone="success" role="status" title={flow.result.message}>
            {flow.result.data.skipped > 0 && TEXT.done.skipped(flow.result.data.skipped)}
          </Alert>
          <div className="flex flex-wrap gap-2">
            <ButtonLink to={back}>{TEXT.done.continue}</ButtonLink>
            <Button variant="outline" onClick={flow.reset}>
              {TEXT.done.again}
            </Button>
          </div>
        </CardBody>
      </Card>
    )
  }

  return (
    <>
      <Card>
        <CardHeader
          title={TEXT.prepare.title}
          description={TEXT.prepare.description(definition.maxRows, megabytes(definition.maxFileBytes))}
          actions={
            <Button variant="outline" icon={ArrowDownTrayIcon} onClick={() => void downloadFile(templateUrl(importKey))}>
              {TEXT.prepare.template}
            </Button>
          }
        />
        <CardBody>
          <Columns definition={definition} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={TEXT.choose.title} />
        <CardBody className="space-y-3">
          <FilePicker disabled={flow.checking || flow.saving} onFile={flow.choose} />
          {flow.checking && (
            <p role="status" className="flex items-center gap-2 text-sm text-fg-muted">
              <Spinner /> {TEXT.choose.checking}
            </p>
          )}
          <FormError error={flow.checkError} />
        </CardBody>
      </Card>
      {flow.checked && (
        <Card>
          <CardHeader title={TEXT.review.title} />
          <CardBody className="space-y-3">
            {flow.changed && <Alert tone="info">{TEXT.changed}</Alert>}
            <ImportReview
              // A new check starts with fresh choices.
              key={flow.checked.preview.sha256}
              definition={definition}
              preview={flow.checked.preview}
              saving={flow.saving}
              error={flow.saveError}
              onSave={flow.save}
            />
          </CardBody>
        </Card>
      )}
    </>
  )
}

/** `/imports/:key`: prepare a workbook, check it, then import the accepted rows. */
export function SpreadsheetImportPage() {
  const { key = '' } = useParams()
  const definition = useImportDefinition(key)
  useDocumentTitle(definition.status === 'ready' ? TEXT.title(definition.data.title) : null)

  if (definition.status === 'loading') return <Loading />
  if (definition.status === 'error') return <FormError error={definition.error} />
  const title = TEXT.title(definition.data.title)

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={TEXT.description}
        eyebrow={definition.data.returnPath ? <Breadcrumb items={[{ label: definition.data.title, to: definition.data.returnPath }, { label: title }]} /> : undefined}
      />
      <ImportSteps importKey={key} definition={definition.data} />
    </div>
  )
}
