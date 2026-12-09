import { useSearchParams } from 'react-router'

import { PageHeader, Tabs } from '@/platform/ui'

import { BackupsTab } from './BackupsTab.view'
import { LogsTab } from './LogsTab.view'
import { ErrorsTab, PerformanceTab } from './Metrics.view'
import { OverviewTab } from './OverviewTab.view'
import { SYSTEM_TEXT as TEXT } from './system.messages'
import { SYSTEM_TABS as TABS, type SystemTab } from './system.tabs'

/**
 * `/admin/system` for SUPER_ADMIN. Each tab mounts (and so fetches) only when opened, and again
 * when reopened, so the page never shows stale numbers without saying when they were read. The
 * open tab is in the address (`?tab=logs&requestId=…`), so other screens can link to it.
 */
export function SystemHealthPage() {
  const [params, setParams] = useSearchParams()
  const selected = Math.max(0, TABS.indexOf(params.get('tab') as SystemTab))
  const requestId = params.get('requestId') ?? ''
  return (
    <div className="space-y-6">
      <PageHeader title={TEXT.title} description={TEXT.description} />
      <Tabs
        label={TEXT.tabs.label}
        selectedIndex={selected}
        onChange={(index) => setParams(index === 0 ? {} : { tab: TABS[index] ?? 'overview' }, { replace: true })}
        tabs={[
          { id: 'overview', label: TEXT.tabs.overview, content: <OverviewTab /> },
          { id: 'performance', label: TEXT.tabs.performance, content: <PerformanceTab /> },
          { id: 'errors', label: TEXT.tabs.errors, content: <ErrorsTab /> },
          { id: 'backups', label: TEXT.tabs.backups, content: <BackupsTab /> },
          // Keyed by the linked request, so following another link starts a fresh filter.
          { id: 'logs', label: TEXT.tabs.logs, content: <LogsTab key={requestId} requestId={requestId} /> },
        ]}
      />
    </div>
  )
}
