import { Link } from 'react-router'

import { useCurrentUser } from '@/platform/auth/auth.hook'
import { hasRole } from '@/platform/auth/roles'
import type { NavItem } from '@/platform/registry/registry'
import { ArrowRightIcon } from '@heroicons/react/20/solid'

import { cardClasses } from '@/platform/ui'

import { CONTROL_CENTER_TEXT as TEXT } from './controlCenter.messages'
import { ControlCenterPageHeader } from './ControlCenterPageHeader.view'

export function ControlCenterOverview({ sections }: { sections: readonly NavItem[] }) {
  const user = useCurrentUser()
  const visible = sections.filter((section) => !section.minRole || hasRole(user.role, section.minRole))
  return (
    <div className="space-y-section">
      <ControlCenterPageHeader title={TEXT.title} description={TEXT.description} eyebrow={TEXT.administration} />
      <div>
        <h2 className="text-section text-fg">{TEXT.areas}</h2>
        <p className="mt-1 text-sm text-fg-muted">{TEXT.overviewDescription}</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((section) => {
          const Icon = section.icon
          return (
            <li key={section.path}>
              <Link to={section.path} className={`${cardClasses({ interactive: true })} flex h-full flex-col items-start gap-3 p-5`}>
                {Icon && <span className="rounded-md bg-accent-quiet p-2 text-accent"><Icon aria-hidden="true" className="size-5" /></span>}
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-fg">{section.label}</span>
                  {section.description && <span className="mt-1 block text-sm text-fg-muted">{section.description}</span>}
                </span>
                <ArrowRightIcon aria-hidden="true" className="size-4 text-accent" />
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
