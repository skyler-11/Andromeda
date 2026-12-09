import { DocumentMagnifyingGlassIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'

import { Alert, Card, EmptyState, Field, SearchInput, Select, Switch } from '@/platform/ui'

import { LogTable } from './LogTable.view'
import { DEFAULT_LOG_FILTERS, LOG_LEVELS, LOG_LIMITS } from './logs.format'
import { RemoteSection } from './RemoteSection.view'
import type { LogFilters, LogLevel } from './system.api'
import { useLogs } from './system.hook'
import { SYSTEM_TEXT } from './system.messages'

const TEXT = SYSTEM_TEXT.logs

const LEVEL_OPTIONS = LOG_LEVELS.map((level) => ({ value: level, label: TEXT.levels[level] }))
const LIMIT_OPTIONS = LOG_LIMITS.map((limit) => ({ value: String(limit), label: String(limit) }))

/**
 * System health → Logs: the end of the server log file, newest first. It loads only while the tab
 * is open (and every 10 s with auto-refresh). `requestId` comes from links elsewhere, such as the
 * Errors tab, and starts the tab filtered to that request.
 */
export function LogsTab({ requestId = '' }: { requestId?: string }) {
  const [filters, setFilters] = useState<LogFilters>({ ...DEFAULT_LOG_FILTERS, requestId })
  const [searchText, setSearchText] = useState('')
  const [requestText, setRequestText] = useState(requestId)
  const [autoRefresh, setAutoRefresh] = useState(false)
  const remote = useLogs(filters, autoRefresh)
  const change = (patch: Partial<LogFilters>) => setFilters((current) => ({ ...current, ...patch }))

  function filterByRequest(id: string) {
    setRequestText(id)
    change({ requestId: id })
  }

  return (
    <div className="space-y-5">
      <Card className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-[12rem_minmax(0,1fr)_minmax(0,1fr)_7rem]">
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
      <RemoteSection remote={remote} actions={<Switch label={TEXT.autoRefresh} checked={autoRefresh} onChange={setAutoRefresh} className="items-center" />}>
        {(data) =>
          !data.available ? (
            <Alert tone="info" title={TEXT.unavailableTitle}>
              {TEXT.unavailable}
            </Alert>
          ) : data.entries.length === 0 ? (
            <Card>
              <EmptyState icon={DocumentMagnifyingGlassIcon} title={TEXT.emptyTitle} description={TEXT.emptyDescription} />
            </Card>
          ) : (
            <div className="space-y-2">
              {data.file && <p className="text-xs text-fg-muted">{TEXT.file(data.file)}</p>}
              <LogTable entries={data.entries} onRequestId={filterByRequest} />
            </div>
          )
        }
      </RemoteSection>
    </div>
  )
}
