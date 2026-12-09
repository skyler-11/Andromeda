import type { ReactNode } from 'react'

import { PageHeader } from '@/platform/ui/core/PageHeader.view'

import { MotionSamples } from './motion.view'
import { ChartSamples, ErrorPageSamples, OverlaySamples } from './overlays.view'
import { CoreSamples, DataSamples, FormSamples } from './samples.view'
import { VirtualTableSample } from './virtual.view'

/** Renders its content twice, in a light and a dark panel, to compare both themes at once. */
function ThemePanels({ render }: { render: () => ReactNode }) {
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {(['light', 'dark'] as const).map((theme) => (
        <div key={theme} className={`${theme} space-y-6 rounded-lg border border-border bg-canvas p-4 text-fg`}>
          <p className="text-xs font-semibold text-fg-muted uppercase">{theme} theme</p>
          {render()}
        </div>
      ))}
    </div>
  )
}

/** Development-only catalogue of the design system at /dev/ui; excluded from production builds. */
export function Gallery() {
  return (
    <div className="space-y-8">
      <PageHeader
        title="Component gallery"
        description="Every shared component in both themes. Build screens from these; see docs/frontend-design-system.md."
      />
      <ThemePanels render={() => <CoreSamples />} />
      <ThemePanels render={() => <FormSamples />} />
      <ThemePanels render={() => <DataSamples />} />
      <VirtualTableSample />
      <OverlaySamples />
      <ChartSamples />
      <MotionSamples />
      <ErrorPageSamples />
    </div>
  )
}
