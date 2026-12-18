import { ArrowDownTrayIcon, CheckCircleIcon } from '@heroicons/react/20/solid'
import { useEffect, useRef } from 'react'
import { useParams } from 'react-router'

import { downloadFile } from '@/platform/api/download'
import { FormError } from '@/platform/auth/form.view'
import { useDocumentTitle } from '@/platform/layout/documentTitle.hook'
import { Loading } from '@/platform/pages/pages.view'
import { Alert, Badge, Breadcrumb, Button, ButtonLink, Card, CardBody, CardHeader, CountSummary, PageHeader, Spinner, Stepper } from '@/platform/ui'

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
  const step = flow.result ? 2 : flow.checked ? 1 : 0
  const previous = useRef(step)
  const progress = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (previous.current !== step) progress.current?.focus()
    previous.current = step
  }, [step])

  return (
    <>
      <div ref={progress} tabIndex={-1} className="rounded-lg">
        <Stepper label={TEXT.progress} steps={TEXT.steps} currentIndex={step} complete={!!flow.result} />
      </div>
      {flow.result ? (
        <Card>
          <CardBody className="space-y-4 text-center">
            <div role="status">
              <CheckCircleIcon aria-hidden="true" className="mx-auto size-12 text-success-soft-fg" />
              <h2 className="text-section text-fg">{TEXT.done.title}</h2>
              <p className="text-sm text-fg-muted wrap-anywhere">{flow.result.fileName}</p>
              <p>{flow.result.message}</p>
            </div>
            <CountSummary items={[
              { label: TEXT.total, count: flow.result.data.saved + flow.result.data.skipped },
              { label: TEXT.done.saved, count: flow.result.data.saved, tone: 'success' },
              { label: TEXT.done.skipped, count: flow.result.data.skipped, tone: flow.result.data.skipped ? 'warning' : undefined },
            ]} />
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={flow.reset}>{TEXT.done.again}</Button>
              <ButtonLink to={back}>{TEXT.done.continue}</ButtonLink>
            </div>
          </CardBody>
        </Card>
      ) : flow.checked ? (
        <Card>
          <CardHeader title={TEXT.review.title} actions={<FilePicker replace disabled={flow.saving} onFile={flow.choose} />} />
          <CardBody className="space-y-3">
            {flow.changed && <Alert tone="info">{TEXT.changed}</Alert>}
            <ImportReview
              key={flow.checked.preview.sha256}
              definition={definition}
              preview={flow.checked.preview}
              saving={flow.saving}
              error={flow.saveError}
              onSave={flow.save}
              onBack={flow.reset}
            />
          </CardBody>
        </Card>
      ) : (
        <Upload importKey={importKey} definition={definition} flow={flow} />
      )}
    </>
  )
}

function Upload({ importKey, definition, flow }: {
  importKey: string
  definition: ImportDefinition
  flow: ReturnType<typeof useImportFlow>
}) {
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
      <ImportSteps key={key} importKey={key} definition={definition.data} />
    </div>
  )
}
