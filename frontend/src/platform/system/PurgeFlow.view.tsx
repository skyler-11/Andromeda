import { ArrowDownTrayIcon, ArrowLeftIcon, ArrowRightIcon, TrashIcon } from '@heroicons/react/20/solid'
import { useEffect, useId, useRef, useState, type ComponentType, type FormEvent, type ReactNode } from 'react'

import { downloadFile } from '@/platform/api/download'
import { failureOf, type Failure } from '@/platform/auth/form'
import { FormError } from '@/platform/auth/form.view'
import { Alert, Button, Card, CardBody, CardHeader, cn, DateInput, Field, Input } from '@/platform/ui'
import { localDayStartToIso, todayInputValue } from '@/platform/ui/format'

import { LOG_TOOLS_TEXT } from './monitoring.messages'
import { PURGE_CONFIRMATION } from './system.api'

const TEXT = LOG_TOOLS_TEXT.purge

/** Step 2's content: what will be deleted before `before` (ISO-8601); report whether anything will. */
export type PurgeReviewProps = { before: string; onReady: (ready: boolean) => void }

/** An optional "export first" download for the chosen cut-off. */
export type PurgeExport = { label: string; url: string }

export type PurgeFlowProps = {
  title: string
  description: ReactNode
  /** Shows what will be deleted; calls `onReady(true)` when there is something to delete. */
  review: ComponentType<PurgeReviewProps>
  /** Downloads offered before deleting, e.g. CSV and Excel up to the cut-off. */
  exports?: (before: string) => readonly PurgeExport[]
  /** Calls the purge endpoint with the cut-off and the typed confirmation; resolves to the result text. */
  purge: (before: string, confirm: string) => Promise<string>
}

type Step = 0 | 1 | 2

function Steps({ step, id }: { step: Step; id: string }) {
  return (
    <ol aria-label={TEXT.stepsLabel} className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
      {TEXT.steps.map((label, index) => {
        const state = index < step ? 'done' : index === step ? 'current' : 'next'
        return (
          <li key={label} aria-current={state === 'current' ? 'step' : undefined} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={cn(
                'inline-flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ring-1 ring-inset',
                state === 'current' && 'bg-accent-quiet text-accent ring-accent-hairline',
                state === 'done' && 'bg-surface-muted text-fg ring-border',
                state === 'next' && 'text-fg-muted ring-border',
              )}
            >
              {index + 1}
            </span>
            <span id={`${id}-step-${index}`} className={state === 'current' ? 'font-semibold text-fg' : 'text-fg-muted'}>
              {label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Deleting old records in three steps: choose a cut-off date, review what goes (and optionally
 * export it first), then type DELETE. The Delete button stays disabled until the word is typed.
 * The server checks the confirmation too; this flow only makes the decision deliberate.
 */
export function PurgeFlow({ title, description, review: Review, exports, purge }: PurgeFlowProps) {
  const id = useId()
  const [step, setStep] = useState<Step>(0)
  const [day, setDay] = useState('')
  const [dayError, setDayError] = useState<string | undefined>()
  const [ready, setReady] = useState(false)
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<Failure | undefined>()
  const [result, setResult] = useState<string | undefined>()
  const panel = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  const before = localDayStartToIso(day)
  const dayLabel = before ? new Date(before).toLocaleDateString() : ''

  useEffect(() => {
    // Move focus to the new step so keyboard and screen-reader users follow along (not on first render).
    if (moved.current) panel.current?.focus()
  }, [step])

  function go(next: Step) {
    moved.current = true
    setFailure(undefined)
    if (next === 1) setReady(false)
    if (next !== 2) setConfirm('')
    setStep(next)
  }

  function chooseDay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!before) return setDayError(TEXT.required)
    if (day > todayInputValue()) return setDayError(TEXT.future)
    setDayError(undefined)
    setResult(undefined)
    go(1)
  }

  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!before || confirm !== PURGE_CONFIRMATION) return
    setBusy(true)
    setFailure(undefined)
    try {
      setResult(await purge(before, confirm))
      setDay('')
      go(0)
    } catch (caught) {
      setFailure(failureOf(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card aria-labelledby={`${id}-title`}>
      <CardHeader title={<span id={`${id}-title`}>{title}</span>} description={description} />
      <CardBody className="space-y-5">
        {result && (
          <Alert tone="success" role="status">
            {result}
          </Alert>
        )}
        <Steps step={step} id={id} />
        <div ref={panel} tabIndex={-1} aria-labelledby={`${id}-step-${step}`} role="group" className="space-y-4 rounded-md focus:outline-none">
          {step === 0 && (
            <form noValidate onSubmit={chooseDay} className="flex flex-wrap items-end gap-3">
              <Field label={TEXT.cutoff} hint={TEXT.cutoffHint} error={dayError} className="w-full sm:w-72">
                <DateInput value={day} max={todayInputValue()} required onChange={(event) => setDay(event.target.value)} />
              </Field>
              <Button type="submit" icon={ArrowRightIcon} iconPosition="end" className="sm:mb-6">
                {TEXT.review}
              </Button>
            </form>
          )}
          {step === 1 && before && (
            <>
              <Review before={before} onReady={setReady} />
              {exports && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-fg">{TEXT.exportFirst}</span>
                  {exports(before).map((item) => (
                    <Button key={item.url} variant="outline" size="sm" icon={ArrowDownTrayIcon} onClick={() => void downloadFile(item.url)}>
                      {item.label}
                    </Button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" icon={ArrowLeftIcon} onClick={() => go(0)}>
                  {TEXT.back}
                </Button>
                <Button icon={ArrowRightIcon} iconPosition="end" disabled={!ready} onClick={() => go(2)}>
                  {TEXT.continue}
                </Button>
              </div>
            </>
          )}
          {step === 2 && (
            <form noValidate onSubmit={(event) => void remove(event)} className="space-y-4">
              <Field label={TEXT.confirmLabel} hint={TEXT.confirmHint(dayLabel)} className="max-w-sm">
                <Input value={confirm} autoComplete="off" spellCheck={false} onChange={(event) => setConfirm(event.target.value)} />
              </Field>
              <FormError failure={failure} />
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" icon={ArrowLeftIcon} disabled={busy} onClick={() => go(1)}>
                  {TEXT.back}
                </Button>
                <Button type="submit" variant="danger" icon={TrashIcon} loading={busy} disabled={confirm !== PURGE_CONFIRMATION}>
                  {busy ? TEXT.deleting : TEXT.delete}
                </Button>
              </div>
            </form>
          )}
        </div>
      </CardBody>
    </Card>
  )
}
