import { CheckCircleIcon, LightBulbIcon } from '@heroicons/react/20/solid'
import { useId, type ReactNode } from 'react'

import { cn } from '@/platform/ui'

import { PASSWORD_TIPS_TEXT as TEXT } from './auth.messages'

type PasswordTipsProps = {
  /** Changing a known password: adds the "must differ" rule and what happens to other devices. */
  change?: boolean
  /** Extra content at the end, e.g. a link to signed-in devices. */
  footer?: ReactNode
  className?: string
}

function List({ items, icon: Icon, iconClass }: { items: readonly string[]; icon: typeof CheckCircleIcon; iconClass: string }) {
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5 text-sm text-fg">
          <Icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', iconClass)} />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

/** The side panel beside password forms: the server's rules, tips and what happens next. */
export function PasswordTips({ change = false, footer, className }: PasswordTipsProps) {
  const rules = change ? TEXT.rules : TEXT.rules.slice(0, 1)
  const titleId = useId()
  return (
    <aside aria-labelledby={titleId} className={cn('space-y-5', className)}>
      <h2 id={titleId} className="text-section text-fg">
        {TEXT.title}
      </h2>
      <section className="space-y-2.5">
        <h3 className="text-sm font-semibold text-fg">{TEXT.rulesHeading}</h3>
        <List items={rules} icon={CheckCircleIcon} iconClass="text-accent" />
      </section>
      <section className="space-y-2.5">
        <h3 className="text-sm font-semibold text-fg">{TEXT.tipsHeading}</h3>
        <List items={TEXT.tips} icon={LightBulbIcon} iconClass="text-gold" />
      </section>
      {change && (
        <section className="space-y-1.5">
          <h3 className="text-sm font-semibold text-fg">{TEXT.afterHeading}</h3>
          <p className="text-sm text-fg-muted">{TEXT.after}</p>
        </section>
      )}
      {footer}
    </aside>
  )
}
