import type { ReactNode } from 'react'

import { PageHeader } from '@/platform/ui'

import { CONTROL_CENTER_TEXT } from './controlCenter.messages'

type Props = {
  title: string
  description?: ReactNode
  actions?: ReactNode
  eyebrow?: string
}

export function ControlCenterPageHeader({ title, description, actions, eyebrow = CONTROL_CENTER_TEXT.title }: Props) {
  const lastSpace = title.lastIndexOf(' ')
  const first = lastSpace < 0 ? '' : title.slice(0, lastSpace + 1)
  const last = title.slice(lastSpace + 1)

  return (
    <PageHeader
      className="rounded-xl border border-border border-l-4 border-l-accent bg-surface-raised px-5 py-5 sm:px-6"
      eyebrow={<p className="text-xs font-semibold tracking-wider text-accent uppercase">{eyebrow}</p>}
      title={<>{first}<span className="text-accent">{last}</span></>}
      description={description}
      actions={actions}
    />
  )
}
