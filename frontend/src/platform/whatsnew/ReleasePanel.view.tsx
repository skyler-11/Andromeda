import { ArrowLeftIcon, ArrowRightIcon } from '@heroicons/react/20/solid'
import { useId, useState } from 'react'

import { MarkdownContent } from '@/platform/content/Markdown.view'
import { Badge, ButtonLink, cardClasses, cn, tintClass } from '@/platform/ui'

import type { Release, ReleaseSection } from './changelog'
import { formatReleaseDate, isLongEntry, KIND_TINTS } from './releases'
import { WHATS_NEW_TEXT as TEXT } from './whatsnew.messages'

// Entries are short Markdown; the first paragraph sits on the timeline node without a top margin.
const ENTRY_MARKDOWN = 'max-w-none [&>*:first-child]:mt-0 [&_p]:text-sm [&_p]:leading-6 [&_li]:text-sm [&_ul]:text-sm'

/** One change on the timeline; long ones start folded to three lines. */
function Entry({ text, last }: { text: string; last: boolean }) {
  const long = isLongEntry(text)
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  return (
    <li className="relative pb-4 pl-6 last:pb-0">
      {!last && <span aria-hidden="true" className="absolute top-3 bottom-0 left-[0.3125rem] w-px bg-border" />}
      <span aria-hidden="true" className="absolute top-[0.4375rem] left-0 size-2.5 rounded-full border-2 border-(--tint-fg) bg-surface" />
      <div id={id} className={cn(long && !expanded && 'line-clamp-3')}>
        <MarkdownContent className={ENTRY_MARKDOWN}>{text}</MarkdownContent>
      </div>
      {long && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((value) => !value)}
          className="mt-1 rounded-sm text-sm font-medium text-accent underline-offset-2 hover:underline"
        >
          {expanded ? TEXT.showLess : TEXT.showMore}
        </button>
      )}
    </li>
  )
}

function Section({ section }: { section: ReleaseSection }) {
  const title = section.title ?? TEXT.otherSection
  const tint = section.kind ? KIND_TINTS[section.kind] : 'neutral'
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h3 id={headingId}>
        <Badge tone={tint} className="text-xs">
          {title}
        </Badge>
      </h3>
      <ol aria-label={TEXT.entriesLabel(title)} className={tintClass[tint]}>
        {section.entries.map((entry, index) => (
          <Entry key={`${index}-${entry.slice(0, 24)}`} text={entry} last={index === section.entries.length - 1} />
        ))}
      </ol>
    </section>
  )
}

type PanelProps = {
  release: Release
  fresh: boolean
  newer?: Release
  older?: Release
}

/** The selected release: version, date, the "new" mark, its sections on a timeline, and paging. */
export function ReleasePanel({ release, fresh, newer, older }: PanelProps) {
  const titleId = useId()
  return (
    <article aria-labelledby={titleId} className={cn(cardClasses(), 'min-w-0')}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-6 py-5">
        <div className="space-y-1">
          <h2 id={titleId} className="text-title text-fg">
            {release.unreleased ? TEXT.unreleased : TEXT.version(release.version)}
          </h2>
          <p className="text-sm text-fg-muted">
            {release.date ? (
              <>
                {TEXT.released} <time dateTime={release.date}>{formatReleaseDate(release.date)}</time>
              </>
            ) : release.unreleased ? (
              TEXT.unreleasedHint
            ) : (
              TEXT.undated
            )}
          </p>
        </div>
        {fresh && <Badge highlight>{TEXT.newSinceVisit}</Badge>}
      </header>
      <div className="space-y-8 px-6 py-6">
        {release.sections.map((section, index) => (
          <Section key={`${index}-${section.title ?? ''}`} section={section} />
        ))}
      </div>
      {(newer || older) && (
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-6 py-4">
          {older ? (
            <ButtonLink to={`/whats-new/${older.slug}`} variant="outline" rel="prev">
              <ArrowLeftIcon aria-hidden="true" className="size-4" />
              {TEXT.older}{' '}
              <span className="sr-only">{TEXT.releaseWord}</span>{' '}
              <span className="text-fg-muted">{older.version}</span>
            </ButtonLink>
          ) : (
            <span />
          )}
          {newer && (
            <ButtonLink to={`/whats-new/${newer.slug}`} variant="outline" rel="next">
              {TEXT.newer}{' '}
              <span className="sr-only">{TEXT.releaseWord}</span>{' '}
              <span className="text-fg-muted">{newer.version}</span>
              <ArrowRightIcon aria-hidden="true" className="size-4" />
            </ButtonLink>
          )}
        </footer>
      )}
    </article>
  )
}
