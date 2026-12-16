import { ArrowDownTrayIcon, PauseIcon, PlayIcon } from '@heroicons/react/20/solid'
import { DocumentMagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { useId, useMemo, useState } from 'react'

import { Alert, Badge, Button, Card, cn, EmptyState, Field, SearchInput, Select, Switch, type Tint } from '@/platform/ui'

import { LIVE_MAX_ROWS, useLiveLogs, type LiveStatus } from './liveLogs.hook'
import { LogExportDialog } from './LogExport.view'
import { LogTable } from './LogTable.view'
import { DEFAULT_LOG_FILTERS, LOG_LEVELS, LOG_LIMITS, matchesFilters } from './logs.format'
import { LOG_TOOLS_TEXT } from './monitoring.messages'
import { RemoteSection } from './RemoteSection.view'
import type { LogEntry, LogFilters, LogLevel } from './system.api'
import { LOGS_AUTO_REFRESH_MS, LOGS_FALLBACK_POLL_MS, useLogs } from './system.hook'
import { SYSTEM_TEXT } from './system.messages'

const TEXT = SYSTEM_TEXT.logs
const LIVE = LOG_TOOLS_TEXT.live

const LEVEL_OPTIONS = LOG_LEVELS.map((level) => ({ value: level, label: TEXT.levels[level] }))
const LIMIT_OPTIONS = LOG_LIMITS.map((limit) => ({ value: String(limit), label: String(limit) }))
const STATUS_TINTS: Record<LiveStatus | 'paused', Tint> = { connecting: 'info', live: 'success', paused: 'neutral', polling: 'info' }

function LiveStatusBadge({ status, paused, pending }: { status: LiveStatus; paused: boolean; pending: number }) {
  const shown = paused && status !== 'polling' ? 'paused' : status
  return (
    <span role="status" className="inline-flex">
      <span className="sr-only">{LIVE.statusLabel}: </span>
      <Badge dot tone={STATUS_TINTS[shown]}>
        {LIVE.status[shown]}
        {shown === 'paused' && pending > 0 && ` · ${LIVE.pending(pending)}`}
      </Badge>
    </span>
  )
}

/**
 * System health → Logs: the end of the server log file, newest first. It loads only while the tab
 * is open (and every 10 s with auto-refresh). `requestId` comes from links elsewhere, such as the
 * Errors tab, and starts the tab filtered to that request. **Live** follows the log as it is
 * written; where the stream cannot get through (a buffering proxy), it polls every 5 s instead.
 */
export function LogsTab({ requestId = '' }: { requestId?: string }) {
  const [filters, setFilters] = useState<LogFilters>({ ...DEFAULT_LOG_FILTERS, requestId })
  const [searchText, setSearchText] = useState('')
  const [requestText, setRequestText] = useState(requestId)
  const [autoRefresh, setAutoRefresh] = useState(false)
  const [liveOn, setLiveOn] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filtersId = useId()
  const live = useLiveLogs(liveOn, filters.level)
  const polling = liveOn && live.status === 'polling'
  const streaming = liveOn && !polling
  const remote = useLogs(filters, polling ? LOGS_FALLBACK_POLL_MS : !liveOn && autoRefresh ? LOGS_AUTO_REFRESH_MS : false)
  const tail = remote.state.status === 'ready' ? remote.state.data : undefined
  const change = (patch: Partial<LogFilters>) => setFilters((current) => ({ ...current, ...patch }))

  // Streamed lines are filtered here: the stream itself only knows the level.
  const liveEntries = useMemo(
    () => live.entries.filter((entry) => matchesFilters(entry, filters)).slice(0, Math.min(filters.limit, LIVE_MAX_ROWS)),
    [live.entries, filters],
  )

  function filterByRequest(id: string) {
    setRequestText(id)
    change({ requestId: id })
  }

  function toggleLive(on: boolean) {
    if (on) live.start(tail?.entries ?? [])
    setLiveOn(on)
  }

  const controls = tail?.available && (
    <>
      <Switch label={LIVE.label} checked={liveOn} onChange={toggleLive} className="items-center" />
      {liveOn && <LiveStatusBadge status={live.status} paused={live.paused} pending={live.pending} />}
      {streaming && (
        <Button variant="ghost" size="sm" icon={live.paused ? PlayIcon : PauseIcon} onClick={live.paused ? live.resume : live.pause}>
          {live.paused ? LIVE.resume : LIVE.pause}
        </Button>
      )}
      {!liveOn && <Switch label={TEXT.autoRefresh} checked={autoRefresh} onChange={setAutoRefresh} className="items-center" />}
      <Button variant="outline" size="sm" icon={ArrowDownTrayIcon} onClick={() => setExporting(true)}>
        {LOG_TOOLS_TEXT.export.button}
      </Button>
    </>
  )

  function table(entries: readonly LogEntry[], file: string | null) {
    if (entries.length === 0) {
      return (
        <Card>
          <EmptyState icon={DocumentMagnifyingGlassIcon} title={TEXT.emptyTitle} description={TEXT.emptyDescription} />
        </Card>
      )
    }
    return (
      <div className="space-y-2">
        {file && !streaming && <p className="text-xs text-fg-muted">{TEXT.file(file)}</p>}
        <LogTable key={JSON.stringify(filters)} entries={entries} onRequestId={filterByRequest} />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div className="relative sm:contents">
        <Button variant="outline" size="sm" className="sm:hidden" aria-expanded={filtersOpen} aria-controls={filtersId} onClick={() => setFiltersOpen((open) => !open)}>
          {TEXT.toggleFilters}
        </Button>
        <Card id={filtersId} className={cn(
          filtersOpen ? 'grid' : 'hidden sm:grid',
          'absolute top-full right-0 left-0 z-20 mt-2 max-h-[60dvh] gap-4 overflow-auto p-4 shadow-float',
          'sm:static sm:mt-0 sm:max-h-none sm:grid-cols-2 sm:overflow-visible sm:shadow-none lg:grid-cols-[12rem_minmax(0,1fr)_minmax(0,1fr)_7rem]',
        )}>
          <Field label={TEXT.level}>
            <Select value={filters.level} options={LEVEL_OPTIONS} onChange={(event) => change({ level: event.target.value as LogLevel })} />
          </Field>
          <Field label={TEXT.search}>
            <SearchInput
              value={searchText}
              onChange={setSearchText}
              onSearch={(search) => change({ search })}
              placeholder={TEXT.searchPlaceholder}
              maxLength={100}
            />
          </Field>
          <Field label={TEXT.requestId}>
            <SearchInput
              value={requestText}
              onChange={setRequestText}
              onSearch={(id) => change({ requestId: id })}
              placeholder={TEXT.requestIdPlaceholder}
              maxLength={64}
              spellCheck={false}
              className="font-mono"
            />
          </Field>
          <Field label={TEXT.limit}>
            <Select value={String(filters.limit)} options={LIMIT_OPTIONS} onChange={(event) => change({ limit: Number(event.target.value) })} />
          </Field>
        </Card>
      </div>
      {polling && (
        <Alert tone="info" title={LIVE.fallbackTitle}>
          {LIVE.fallback}
        </Alert>
      )}
      <RemoteSection remote={remote} actions={controls}>
        {(data) =>
          !data.available ? (
            <Alert tone="info" title={TEXT.unavailableTitle}>
              {TEXT.unavailable}
            </Alert>
          ) : (
            table(streaming ? liveEntries : data.entries, data.file)
          )
        }
      </RemoteSection>
      {exporting && <LogExportDialog open onClose={() => setExporting(false)} initialLevel={filters.level} />}
    </div>
  )
}
