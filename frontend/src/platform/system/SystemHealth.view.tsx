import type { ReactNode } from 'react'
import { useSearchParams } from 'react-router'

import { ControlCenterPageHeader } from '@/platform/control-center/ControlCenterPageHeader.view'

import { AlertsTab } from './AlertsTab.view'
import { BackupsTab } from './BackupsTab.view'
import { HealthTab, MaintenanceTab } from './HealthTab.view'
import { LogsTab } from './LogsTab.view'
import { ErrorsTab, PerformanceTab } from './Metrics.view'
import { OverviewTab } from './OverviewTab.view'
import { RetentionTab, type RetentionPanel } from './RetentionTab.view'
import { SYSTEM_TEXT as TEXT } from './system.messages'
import { SYSTEM_TABS, type SystemTab } from './system.tabs'

type SystemHealthProps = {
  modules?: readonly string[]
  retention?: readonly RetentionPanel[]
}

/** The parent provides navigation; the query selects the only mounted section. */
export function SystemHealthPage({ modules = [], retention = [] }: SystemHealthProps) {
  const [params] = useSearchParams()
  const requested = params.get('tab')
  const selected: SystemTab = SYSTEM_TABS.find((tab) => tab === requested) ?? 'overview'
  const requestId = params.get('requestId') ?? ''
  const sections: Record<SystemTab, ReactNode> = {
    overview: <OverviewTab />,
    health: <HealthTab />,
    maintenance: <MaintenanceTab />,
    alerts: <AlertsTab modules={modules} />,
    performance: <PerformanceTab />,
    errors: <ErrorsTab />,
    logs: <LogsTab key={requestId} requestId={requestId} />,
    backups: <BackupsTab />,
    retention: <RetentionTab panels={retention} />,
  }
  return (
    <div className="space-y-section">
      <ControlCenterPageHeader title={TEXT.tabs[selected]} description={TEXT.descriptions[selected]} eyebrow={TEXT.title} />
      <section aria-label={TEXT.tabs[selected]} className="space-y-section">
        {sections[selected]}
      </section>
    </div>
  )
}
