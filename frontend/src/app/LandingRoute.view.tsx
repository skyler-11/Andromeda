// The app's CHANGELOG.md, bundled at build time like What's new. Imported only by this lazily
// loaded route, so the notes and the Markdown renderer stay out of the main bundle.
import changelog from 'virtual:app-changelog'

import type { LandingConfig } from '@/platform/landing/landing'
import { LandingPage } from '@/platform/landing/Landing.view'

export function LandingRoute({ appName, config }: { appName: string; config: LandingConfig }) {
  return <LandingPage appName={appName} config={config} changelog={config.showWhatsNew ? changelog : ''} />
}
