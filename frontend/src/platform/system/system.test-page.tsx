import { Link } from 'react-router'

import { SystemHealthPage } from './SystemHealth.view'
import { SYSTEM_TEXT } from './system.messages'
import { SYSTEM_TABS, systemTabSearch } from './system.tabs'

/** Stand-in for the parent sidebar, which is not part of the system page. */
export function SystemTestPage({ modules = [] }: { modules?: readonly string[] }) {
  return (
    <>
      <nav aria-label="System navigation">
        {SYSTEM_TABS.map((tab) => <Link key={tab} to={tab === 'overview' ? '/' : { search: systemTabSearch(tab) }}>{SYSTEM_TEXT.tabs[tab]}</Link>)}
      </nav>
      <SystemHealthPage modules={modules} />
    </>
  )
}
