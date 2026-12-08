import { ServerStackIcon } from '@heroicons/react/24/outline'

import { PageHeader, Tabs } from '@/platform/ui'

import { BackupsTab } from './BackupsTab.view'
import { ErrorsTab, PerformanceTab } from './Metrics.view'
import { OverviewTab } from './OverviewTab.view'
import { SYSTEM_TEXT as TEXT } from './system.messages'

/**
 * `/admin/system` for SUPER_ADMIN. Each tab mounts (and so fetches) only when opened, and again
 * when reopened, so the page never shows stale numbers without saying when they were read.
 */
export function SystemHealthPage() {
  return (
    <div className="space-y-6">
      <PageHeader title={TEXT.title} description={TEXT.description} icon={ServerStackIcon} tint="secondary" />
      <Tabs
        label={TEXT.tabs.label}
        tabs={[
          { id: 'overview', label: TEXT.tabs.overview, content: <OverviewTab /> },
          { id: 'performance', label: TEXT.tabs.performance, content: <PerformanceTab /> },
          { id: 'errors', label: TEXT.tabs.errors, content: <ErrorsTab /> },
          { id: 'backups', label: TEXT.tabs.backups, content: <BackupsTab /> },
        ]}
      />
    </div>
  )
}
