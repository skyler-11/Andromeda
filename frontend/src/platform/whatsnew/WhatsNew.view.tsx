import { SparklesIcon } from '@heroicons/react/24/outline'
import { useEffect, useMemo } from 'react'

import { MarkdownContent } from '@/platform/content/Markdown.view'
import { cardClasses, cn, EmptyState, PageHeader } from '@/platform/ui'

import { releaseNotes } from './changelog'
import { useWhatsNew } from './whatsnew.hook'
import { WHATS_NEW_TEXT as TEXT } from './whatsnew.messages'

/** `/whats-new`: the app's release notes. Opening it clears the "New" dot for this version. */
export function WhatsNewPage({ changelog, version }: { changelog: string; version: string }) {
  const notes = useMemo(() => releaseNotes(changelog), [changelog])
  const { markSeen } = useWhatsNew(version)
  useEffect(() => markSeen(), [markSeen])

  // A reading column (Apple): large type and generous padding, centred in the content width.
  return (
    <div className="mx-auto w-full max-w-3xl space-y-8">
      <PageHeader title={TEXT.title} description={TEXT.description(version)} />
      {notes ? (
        <div className={cn(cardClasses(), 'px-6 py-8 sm:px-10 sm:py-10')}>
          <MarkdownContent>{notes}</MarkdownContent>
        </div>
      ) : (
        <div className={cardClasses()}>
          <EmptyState icon={SparklesIcon} title={TEXT.emptyTitle} description={TEXT.emptyMessage} />
        </div>
      )}
    </div>
  )
}
