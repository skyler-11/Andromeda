// The app's own CHANGELOG.md at the repository root, bundled as text at build time. Imported only
// by this lazily loaded route, so the notes and the Markdown renderer stay out of the main bundle.
import changelog from 'virtual:app-changelog'

import { WhatsNewPage } from '@/platform/whatsnew/WhatsNew.view'

export function WhatsNewRoute({ version }: { version: string }) {
  return <WhatsNewPage changelog={changelog} version={version} />
}
