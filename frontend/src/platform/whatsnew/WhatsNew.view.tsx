import { SparklesIcon } from '@heroicons/react/24/outline'
import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'

import { useDocumentTitle } from '@/platform/layout/documentTitle.hook'
import { cardClasses, EmptyState, PageHeader } from '@/platform/ui'

import { newSince, parseChangelog } from './changelog'
import { ReleasePanel } from './ReleasePanel.view'
import { ReleaseRail } from './ReleaseRail.view'
import { useWhatsNew } from './whatsnew.hook'
import { WHATS_NEW_TEXT as TEXT } from './whatsnew.messages'

/**
 * `/whats-new` and `/whats-new/:version`: the app's release notes as a timeline. The rail lists
 * every release; the panel shows one, with its own address and older/newer links. Opening the
 * page clears the "New" dot for this version; releases after the version this browser saw last
 * are marked "New since your last visit".
 */
export function WhatsNewPage({ changelog, version }: { changelog: string; version: string }) {
  const releases = useMemo(() => parseChangelog(changelog), [changelog])
  const { seen, markSeen } = useWhatsNew(version)
  // The version seen before this visit, read once: marking this visit seen must not clear the marks.
  const [lastSeen] = useState(seen)
  const fresh = useMemo(() => newSince(releases, lastSeen), [releases, lastSeen])
  const { version: slug } = useParams()
  useEffect(() => markSeen(), [markSeen])
  useDocumentTitle(TEXT.title)

  const header = <PageHeader title={TEXT.title} description={TEXT.description(version)} />

  if (releases.length === 0) {
    return (
      <div className="space-y-section">
        {header}
        <div className={cardClasses()}>
          <EmptyState icon={SparklesIcon} title={TEXT.emptyTitle} description={TEXT.emptyMessage} />
        </div>
      </div>
    )
  }

  // The plain address opens the newest release, so every view of a release has one address.
  const latest = releases.find((release) => !release.unreleased) ?? releases[0]
  if (!slug && latest) return <Navigate to={`/whats-new/${latest.slug}`} replace />

  const index = releases.findIndex((release) => release.slug === slug)
  const release = releases[index]

  return (
    <div className="space-y-section">
      {header}
      <div className="grid items-start gap-section lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[20rem_minmax(0,60rem)]">
        <ReleaseRail releases={releases} selected={release?.slug ?? ''} fresh={fresh} />
        {release ? (
          <ReleasePanel key={release.slug} release={release} fresh={fresh.has(release.slug)} newer={releases[index - 1]} older={releases[index + 1]} />
        ) : (
          <div className={cardClasses()}>
            <EmptyState
              icon={SparklesIcon}
              title={TEXT.notFoundTitle}
              description={TEXT.notFoundMessage(slug ?? '')}
              action={
                latest && (
                  <Link to={`/whats-new/${latest.slug}`} className="font-medium text-accent underline underline-offset-2">
                    {TEXT.latest}
                  </Link>
                )
              }
            />
          </div>
        )}
      </div>
    </div>
  )
}
