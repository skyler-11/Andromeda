import { FEATURE_HELP } from '@/features/help'
import { helpPageFrom, type HelpPage } from '@/platform/help/help.search'

/**
 * This app's help pages. Each Markdown file starts with `# Title`; add a file here and an entry
 * below. `minRole` hides administrator topics from users, `module` hides a module's topics while
 * it is disabled. Features add their own pages through `FEATURE_HELP` (`src/features/help.ts`).
 * Loaded with the /help route only.
 */
const FILES = import.meta.glob<string>('./*.md', { query: '?raw', import: 'default', eager: true })

type Entry = Omit<HelpPage, 'title' | 'body'>

const ENTRIES: Entry[] = [
  { slug: 'getting-started', summary: 'Signing in, finding your way around and signing out.' },
  { slug: 'passwords', summary: 'Changing your password, set-password links and locked accounts.' },
  { slug: 'devices', summary: 'See where you are signed in and sign out other devices.' },
  { slug: 'personalize', summary: 'Theme, accent colour, navigation layout and density.' },
  { slug: 'admin-users', summary: 'Add users, reset passwords, unlock accounts and end sessions.', minRole: 'ADMIN' },
  { slug: 'audit-log', summary: 'Find sign-ins and administrator changes.', minRole: 'ADMIN', module: 'audit' },
  { slug: 'email', summary: 'Watch the outbox, retry failures and test delivery.', minRole: 'ADMIN', module: 'email' },
  { slug: 'maintenance', summary: 'Keep users out while you work on the app.', minRole: 'SUPER_ADMIN' },
  { slug: 'system-health', summary: 'Server status, timings, errors, backups and restore.', minRole: 'SUPER_ADMIN' },
]

function page(entry: Entry): HelpPage {
  const markdown = FILES[`./${entry.slug}.md`]
  if (markdown === undefined) throw new Error(`Missing help page ${entry.slug}.md`)
  return helpPageFrom({ ...entry, markdown })
}

export const HELP_PAGES: readonly HelpPage[] = [...ENTRIES.map(page), ...FEATURE_HELP.map(helpPageFrom)]
