import { ChevronRightIcon, XMarkIcon } from '@heroicons/react/20/solid'
import { Fragment, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

import { Badge, cn, CopyButton, IconButton, Pagination } from '@/platform/ui'
import { formatDateTime } from '@/platform/ui/format'

import { isBlock, LEVEL_TONES, logTime, summarize } from './logs.format'
import { useLogViewport } from './logViewport.hook'
import type { LogEntry } from './system.api'
import { SYSTEM_TEXT } from './system.messages'

const TEXT = SYSTEM_TEXT.logs
const headClass = 'sticky top-0 z-10 h-control border-b border-border bg-surface px-[calc(var(--spacing-cell-x)-4px)] text-xs font-medium whitespace-nowrap text-fg-muted'
const cellClass = 'px-[calc(var(--spacing-cell-x)-4px)] py-cell-y align-middle'
/** Request IDs are shortened to this many characters in the table; the details show them whole. */
const SHORT_ID = 12
const shortId = (id: string) => id.slice(0, SHORT_ID)
const PAGE_SIZE = 20

function JsonHighlight({ json }: { json: string }) {
  const tokens = /"(?:\\.|[^"\\])*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b/g
  const parts: ReactNode[] = []
  let end = 0
  for (const match of json.matchAll(tokens)) {
    const start = match.index
    parts.push(json.slice(end, start))
    const token = match[0]
    const isKey = token.startsWith('"') && /^\s*:/.test(json.slice(start + token.length))
    parts.push(
      <span key={start} className={isKey ? 'text-accent' : token.startsWith('"') ? 'text-success-soft-fg' : 'text-warning-soft-fg'}>
        {token}
      </span>,
    )
    end = start + token.length
  }
  parts.push(json.slice(end))
  return <>{parts}</>
}

function Details({ entry, onClose, id, panelRef }: { entry: LogEntry; onClose: () => void; id: string; panelRef: RefObject<HTMLElement | null> }) {
  const fields = Object.entries(entry.fields)
  const inline = fields.filter(([, value]) => !isBlock(value))
  const blocks = fields.filter(([, value]) => isBlock(value))
  const json = JSON.stringify(entry, null, 2)
  return (
    <aside ref={panelRef} id={id} aria-label={TEXT.detailsTitle} tabIndex={0} className="min-h-0 min-w-0 space-y-4 overflow-auto rounded-md border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-fg-muted">{TEXT.detailsTitle}</p>
          <h3 className="break-all font-mono text-sm font-semibold text-fg">{entry.event}</h3>
          <p className="text-xs text-fg-muted">{entry.timestamp ? formatDateTime(entry.timestamp) : TEXT.unknownTime}</p>
        </div>
        <IconButton icon={XMarkIcon} label={TEXT.closeDetails} size="sm" onClick={onClose} />
      </div>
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
      <div className="space-y-2 border-t border-border pt-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-fg">{TEXT.jsonTitle}</h4>
          <CopyButton value={json} label={TEXT.copyJson} />
        </div>
        <p className="text-xs text-fg-muted">{TEXT.jsonNote}</p>
        <pre aria-label={TEXT.jsonTitle} tabIndex={0} className="max-h-96 overflow-auto rounded-md border border-border bg-inset p-3 font-mono text-code leading-5 text-fg">
          <JsonHighlight json={json} />
        </pre>
      </div>
    </aside>
  )
}

function LogRow({ entry, index, open, detailsId, onSelect, onRequestId }: {
  entry: LogEntry
  index: number
  open: boolean
  detailsId: string
  onSelect: (button: HTMLButtonElement) => void
  onRequestId: (id: string) => void
}) {
  const time = logTime(entry.timestamp)
  const summary = summarize(entry)
  const buttonRef = useRef<HTMLButtonElement>(null)
  return (
    <tr
      onClick={() => { if (buttonRef.current) onSelect(buttonRef.current) }}
      className={cn('h-row cursor-pointer border-t border-border transition-colors hover:bg-row-hover', index === 0 && 'border-t-0', open && 'bg-row-hover')}
    >
      <td className={cellClass}>
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls={open ? detailsId : undefined}
          aria-label={TEXT.expand(entry.event, time ?? TEXT.unknownTime)}
          onClick={(event) => { event.stopPropagation(); onSelect(event.currentTarget) }}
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
            onClick={(event) => { event.stopPropagation(); onRequestId(entry.requestId ?? '') }}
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
        <span className="block truncate text-fg" title={entry.fields.user}>{entry.fields.user || SYSTEM_TEXT.errors.none}</span>
        <span className="block truncate font-mono text-code text-fg-muted" title={entry.fields.client_ip}>
          {entry.fields.client_ip || SYSTEM_TEXT.errors.none}
        </span>
      </td>
      <td className={cellClass}>
        <span className="block truncate font-mono text-code text-fg-muted" title={summary}>
          {summary}
        </span>
      </td>
    </tr>
  )
}

/** Stable row keys across refreshes (new lines arrive at the top), so an open row stays open. */
function rowKeys(entries: readonly LogEntry[]): string[] {
  const seen = new Map<string, number>()
  return entries.map((entry) => {
    const base = JSON.stringify(entry)
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    return `${base}#${count}`
  })
}

/** Log lines with a selectable details panel; request IDs filter related lines. */
export function LogTable({ entries, onRequestId }: { entries: readonly LogEntry[]; onRequestId: (id: string) => void }) {
  const [page, setPage] = useState(1)
  const [snapshot, setSnapshot] = useState<readonly LogEntry[] | null>(null)
  const shown = snapshot ?? entries
  const keys = rowKeys(shown)
  const [selection, setSelection] = useState<{ key: string; entry: LogEntry } | null>(null)
  const selectedKey = selection?.key ?? null
  const selectedButton = useRef<HTMLButtonElement | null>(null)
  const detailsRef = useRef<HTMLElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const height = useLogViewport(area)
  const detailsId = useId()
  const start = (page - 1) * PAGE_SIZE
  const visible = shown.slice(start, start + PAGE_SIZE)

  useLayoutEffect(() => {
    if (selectedKey !== null) detailsRef.current?.focus()
    else if (selectedButton.current) {
      if (selectedButton.current.isConnected) selectedButton.current.focus()
      else scroller.current?.focus()
      selectedButton.current = null
    }
  }, [selectedKey])

  function changePage(next: number) {
    setSnapshot(next === 1 ? null : snapshot ?? entries.slice())
    setPage(next)
    if (scroller.current) scroller.current.scrollTop = 0
  }

  return (
    <div
      ref={area}
      style={{ height }}
      className={cn(
        'grid min-w-0 gap-4',
        selection && 'min-h-[24rem] grid-rows-[minmax(0,1fr)_minmax(0,1fr)] sm:min-h-0 sm:grid-rows-1 sm:grid-cols-[minmax(0,1fr)_minmax(14rem,24rem)]',
      )}
    >
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <div ref={scroller} role="region" aria-label={TEXT.scrollRegion} tabIndex={0} className="min-h-0 min-w-0 flex-1 overflow-auto rounded-md border border-border bg-surface">
          <table className="w-full min-w-[56rem] table-fixed text-left text-sm">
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
                <th scope="col" className={cn(headClass, 'w-36')}>
                  {TEXT.columns.identity}
                </th>
                <th scope="col" className={headClass}>
                  {TEXT.columns.summary}
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((entry, index) => (
                <LogRow
                  key={keys[start + index]}
                  entry={entry}
                  index={index}
                  open={keys[start + index] === selectedKey}
                  detailsId={detailsId}
                  onSelect={(button) => {
                    selectedButton.current = button
                    const key = keys[start + index]
                    if (key) setSelection((current) => current?.key === key ? null : { key, entry })
                  }}
                  onRequestId={onRequestId}
                />
              ))}
            </tbody>
          </table>
        </div>
        <div className="shrink-0 space-y-1">
          <Pagination page={page} totalPages={Math.ceil(shown.length / PAGE_SIZE)} total={shown.length} itemLabel={TEXT.loadedLines} onPageChange={changePage} />
          <p className="text-xs text-fg-muted">{snapshot ? TEXT.snapshotNote : TEXT.recentNote}</p>
        </div>
      </div>
      {selection && <Details entry={selection.entry} id={detailsId} panelRef={detailsRef} onClose={() => setSelection(null)} />}
    </div>
  )
}
