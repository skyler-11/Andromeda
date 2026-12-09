import {
  ArchiveBoxIcon,
  BellAlertIcon,
  ChartBarIcon,
  CommandLineIcon,
  ExclamationTriangleIcon,
  Squares2X2Icon,
  TrashIcon,
} from '@heroicons/react/16/solid'
import { useSearchParams } from 'react-router'

import { PageHeader, Tabs, type TabItem } from '@/platform/ui'

import { AlertsTab } from './AlertsTab.view'
import { BackupsTab } from './BackupsTab.view'
import { LogsTab } from './LogsTab.view'
import { ErrorsTab, PerformanceTab } from './Metrics.view'
import { OverviewTab } from './OverviewTab.view'
import { RetentionTab, type RetentionPanel } from './RetentionTab.view'
import { SYSTEM_TEXT as TEXT } from './system.messages'
import { SYSTEM_TABS as TABS, type SystemTab } from './system.tabs'

type SystemHealthProps = {
  /** Enabled module names from `/meta`, e.g. to say whether alert emails can be sent. */
  modules?: readonly string[]
  /** Retention panels of enabled modules (`FrontendModule.retention`). */
  retention?: readonly RetentionPanel[]
}

/**
 * `/admin/system` for SUPER_ADMIN. Each tab mounts (and so fetches) only when opened, and again
 * when reopened, so the page never shows stale numbers without saying when they were read. The
 * open tab is in the address (`?tab=logs&requestId=…`), so other screens and the alert email can
 * link to it.
 */
export function SystemHealthPage({ modules = [], retention = [] }: SystemHealthProps) {
  const [params, setParams] = useSearchParams()
  const selected = Math.max(0, TABS.indexOf(params.get('tab') as SystemTab))
  const requestId = params.get('requestId') ?? ''
  const tabs: Record<SystemTab, Omit<TabItem, 'id'>> = {
    overview: { label: TEXT.tabs.overview, icon: Squares2X2Icon, content: <OverviewTab /> },
    alerts: { label: TEXT.tabs.alerts, icon: BellAlertIcon, content: <AlertsTab modules={modules} /> },
    performance: { label: TEXT.tabs.performance, icon: ChartBarIcon, content: <PerformanceTab /> },
    errors: { label: TEXT.tabs.errors, icon: ExclamationTriangleIcon, content: <ErrorsTab /> },
    // Keyed by the linked request, so following another link starts a fresh filter.
    logs: { label: TEXT.tabs.logs, icon: CommandLineIcon, content: <LogsTab key={requestId} requestId={requestId} /> },
    backups: { label: TEXT.tabs.backups, icon: ArchiveBoxIcon, content: <BackupsTab /> },
    retention: { label: TEXT.tabs.retention, icon: TrashIcon, content: <RetentionTab panels={retention} /> },
  }
  return (
    <div className="space-y-section">
      <PageHeader title={TEXT.title} description={TEXT.description} />
      <Tabs
        label={TEXT.tabs.label}
        selectedIndex={selected}
        onChange={(index) => setParams(index === 0 ? {} : { tab: TABS[index] ?? 'overview' }, { replace: true })}
        tabs={TABS.map((id) => ({ id, ...tabs[id] }))}
      />
    </div>
  )
}
