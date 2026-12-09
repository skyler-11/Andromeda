import type { HelpSource } from '@/platform/help/help.search'

import markdown from './requests.md?raw'

export const REQUESTS_HELP: HelpSource = {
  slug: 'requests',
  summary: 'Submit, cancel and review requests.',
  markdown,
}
