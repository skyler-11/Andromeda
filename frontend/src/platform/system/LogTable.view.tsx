import { ChevronRightIcon } from '@heroicons/react/20/solid'
import { Fragment, useId, useState } from 'react'

import { Badge, cn, CopyButton } from '@/platform/ui'
import { formatDateTime } from '@/platform/ui/format'

import { isBlock, LEVEL_TONES, logTime, summarize } from './logs.format'
import type { LogEntry } from './system.api'
import { SYSTEM_TEXT } from './system.messages'

const TEXT = SYSTEM_TEXT.logs
const headClass = 'sticky top-0 z-10 h-control border-b border-border bg-surface px-[calc(var(--spacing-cell-x)-4px)] text-xs font-medium whitespace-nowrap text-fg-muted'
const cellClass = 'px-[calc(var(--spacing-cell-x)-4px)] py-cell-y align-middle'
/** Request IDs are shortened to this many characters in the table; the details show them whole. */
const SHORT_ID = 12
const shortId = (id: string) => id.slice(0, SHORT_ID)

function Details({ entry }: { entry: LogEntry }) {
  const fields = Object.entries(entry.fields)
  const inline = fields.filter(([, value]) => !isBlock(value))
  const blocks = fields.filter(([, value]) => isBlock(value))
  return (
    <div className="space-y-4 px-3 py-4">
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_minmax(0,1fr)]">
        {entry.logger && (
          <>
            <dt className="text-fg-muted">{TEXT.logger}</dt>
            <dd className="font-mono text-code break-all text-fg">{entry.logger}</dd>
          </>
        )}
        {entry.requestId && (
          <>
            <dt className="text-fg-muted">{TEXT.fullRequestId}</dt>
            <dd className="flex items-center gap-1 font-mono text-code break-all text-fg">
              {entry.requestId}
              <CopyButton value={entry.requestId} label={SYSTEM_TEXT.errors.copy(entry.requestId)} />
            </dd>
          </>
        )}
        {inline.map(([key, value]) => (
          <Fragment key={key}>
            <dt className="font-mono text-code text-fg-muted">{key}</dt>
            <dd className="font-mono text-code break-all text-fg">{value}</dd>
          </Fragment>
        ))}
      </dl>
      {fields.length === 0 && <p className="text-sm text-fg-muted">{TEXT.noFields}</p>}
      {blocks.map(([key, value]) => (
        <div key={key} className="space-y-1">
          <p className="font-mono text-code text-fg-muted">{key}</p>
          {/* Tracebacks keep their lines; long ones scroll inside the block, not the page. */}
          <pre tabIndex={0} className="max-h-72 overflow-auto rounded-md border border-border bg-inset p-3 font-mono text-code leading-5 text-fg">
            {value}
          </pre>
        </div>
      ))}
    </div>
  )
}

function LogRow({ entry, index, onRequestId }: { entry: LogEntry; index: number; onRequestId: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const detailsId = useId()
  const time = logTime(entry.timestamp)
  const summary = summarize(entry)
  return (
    <>
      <tr className={cn('h-row border-t border-border transition-colors hover:bg-row-hover', index === 0 && 'border-t-0', open && 'bg-row-hover')}>
        <td className={cellClass}>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailsId}
            aria-label={TEXT.expand(entry.event, time ?? TEXT.unknownTime)}
            onClick={() => setOpen((current) => !current)}
            className="inline-flex size-6 items-center justify-center rounded-sm text-fg-muted hover:bg-surface-muted hover:text-fg"
          >
            <ChevronRightIcon aria-hidden="true" className={cn('size-4 transition-transform', open && 'rotate-90')} />
          </button>
        </td>
        <td className={cn(cellClass, 'whitespace-nowrap text-fg-muted')}>
          {entry.timestamp ? (
            <time dateTime={entry.timestamp} title={formatDateTime(entry.timestamp)}>
              {time}
            </time>
          ) : (
            TEXT.unknownTime
          )}
        </td>
        <td className={cellClass}>
          <Badge tone={LEVEL_TONES[entry.level] ?? 'neutral'}>{entry.level}</Badge>
        </td>
        <th scope="row" className={cn(cellClass, 'truncate font-mono text-code font-medium text-fg')} title={entry.event}>
          {entry.event}
        </th>
        <td className={cn(cellClass, 'whitespace-nowrap')}>
          {entry.requestId ? (
            <button
              type="button"
              onClick={() => onRequestId(entry.requestId ?? '')}
              // The name holds the ID as shown, so speech users can say what they see; the full
              // ID is the title (the description).
              aria-label={TEXT.filterByRequest(shortId(entry.requestId))}
              title={entry.requestId}
              className="rounded-sm font-mono text-code text-accent underline-offset-2 hover:underline"
            >
              {entry.requestId.length > SHORT_ID ? `${shortId(entry.requestId)}…` : entry.requestId}
            </button>
          ) : (
            <span className="text-fg-muted">{SYSTEM_TEXT.errors.none}</span>
          )}
        </td>
        <td className={cellClass}>
          <span className="block truncate font-mono text-code text-fg-muted" title={summary}>
            {summary}
          </span>
        </td>
      </tr>
      <tr id={detailsId} hidden={!open} className="border-t border-border bg-surface">
        <td colSpan={6}>{open && <Details entry={entry} />}</td>
      </tr>
    </>
  )
}

/** Stable row keys across refreshes (new lines arrive at the top), so an open row stays open. */
function rowKeys(entries: readonly LogEntry[]): string[] {
  const seen = new Map<string, number>()
  return entries.map((entry) => {
    const base = `${entry.timestamp}|${entry.event}|${entry.requestId}|${Object.keys(entry.fields).join(',')}`
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    return `${base}#${count}`
  })
}

/** Log lines with time, level, event, request ID (click to filter) and a summary; each row expands. */
export function LogTable({ entries, onRequestId }: { entries: readonly LogEntry[]; onRequestId: (id: string) => void }) {
  const keys = rowKeys(entries)
  return (
    <div className="overflow-x-auto rounded-md border border-border bg-surface">
      <table className="w-full min-w-[46rem] table-fixed text-left text-sm">
        <caption className="sr-only">{TEXT.caption}</caption>
        <thead>
          <tr>
            <td className={cn(headClass, 'w-11')} />
            <th scope="col" className={cn(headClass, 'w-28')}>
              {TEXT.columns.time}
            </th>
            <th scope="col" className={cn(headClass, 'w-24')}>
              {TEXT.columns.level}
            </th>
            <th scope="col" className={cn(headClass, 'w-44')}>
              {TEXT.columns.event}
            </th>
            <th scope="col" className={cn(headClass, 'w-36')}>
              {TEXT.columns.requestId}
            </th>
            <th scope="col" className={headClass}>
              {TEXT.columns.summary}
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry, index) => (
            <LogRow key={keys[index]} entry={entry} index={index} onRequestId={onRequestId} />
          ))}
        </tbody>
      </table>
    </div>
  )
}
