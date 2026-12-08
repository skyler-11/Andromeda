import { useMemo } from 'react'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { HelpCenter } from '@/platform/help/Help.view'
import { visibleHelpPages } from '@/platform/help/help.search'

import { HELP_PAGES } from './pages'

/** `/help` and `/help/:slug` for the signed-in user's role and the enabled modules. */
export function HelpRoute({ modules }: { modules: readonly string[] }) {
  const { role } = useCurrentUser()
  const pages = useMemo(() => visibleHelpPages(HELP_PAGES, role, modules), [role, modules])
  return <HelpCenter pages={pages} />
}
