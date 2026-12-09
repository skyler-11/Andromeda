import { ChevronDownIcon } from '@heroicons/react/20/solid'
import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router'

import { Badge, cn, SearchInput, tintClass } from '@/platform/ui'

import { CHANGE_KINDS, type Release } from './changelog'
import { formatReleaseDate, groupReleases, KIND_TINTS, searchReleases } from './releases'
import { WHATS_NEW_TEXT as TEXT } from './whatsnew.messages'

type RailProps = {
  releases: readonly Release[]
  selected: string
  fresh: ReadonlySet<string>
}

/** Small dots for the kinds of change a release contains; the names are read out instead. */
function KindDots({ release }: { release: Release }) {
  if (release.kinds.length === 0) return null
  return (
    <span className="flex items-center gap-1">
      {release.kinds.map((kind) => (
        <span key={kind} aria-hidden="true" title={TEXT.kinds[kind]} className={cn('size-1.5 rounded-full bg-(--tint-fg)', tintClass[KIND_TINTS[kind]])} />
      ))}
      <span className="sr-only">{release.kinds.map((kind) => TEXT.kinds[kind]).join(', ')}</span>
    </span>
  )
}

function RailEntry({ release, current, fresh }: { release: Release; current: boolean; fresh: boolean }) {
  return (
    <li className="relative pl-6">
      {/* The node on the connecting line; the current release is ringed in gold. */}
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-3.5 left-[0.1875rem] size-2.5 rounded-full border-2',
          current ? 'border-gold bg-gold' : 'border-border-strong bg-surface',
        )}
      />
      <Link
        to={`/whats-new/${release.slug}`}
        aria-current={current ? 'page' : undefined}
        className={cn(
          'flex flex-col gap-1 rounded-md px-2.5 py-2 transition-colors',
          current ? 'bg-accent-quiet text-accent' : 'text-fg hover:bg-surface-muted',
        )}
      >
        {/* Explicit spaces keep the link's name readable ("1.3.0 New February 14, 2027 Added, Fixed"). */}
        <span className="flex items-center justify-between gap-2">
          <span className={cn('font-display text-sm', current ? 'font-bold' : 'font-semibold')}>{release.version}</span>
          {fresh && ' '}
          {fresh && (
            <Badge highlight className="px-2 text-[0.6875rem]">
              {TEXT.newShort}
            </Badge>
          )}
        </span>{' '}
        <span className="flex items-center justify-between gap-2 text-xs">
          <span className={current ? 'text-fg' : 'text-fg-muted'}>
            {release.date ? <time dateTime={release.date}>{formatReleaseDate(release.date)}</time> : release.unreleased ? TEXT.notReleased : TEXT.undated}
          </span>{' '}
          <KindDots release={release} />
        </span>
      </Link>
    </li>
  )
}

/** A colour key for the rail's dots. */
function Legend() {
  return (
    <ul aria-label={TEXT.kindsLabel} className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-fg-muted">
      {CHANGE_KINDS.map((kind) => (
        <li key={kind} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={cn('size-1.5 rounded-full bg-(--tint-fg)', tintClass[KIND_TINTS[kind]])} />
          {TEXT.kinds[kind]}
        </li>
      ))}
    </ul>
  )
}

/**
 * The release rail: search, then releases grouped by year and month on a connecting line. Sticky
 * beside the notes on wide screens; on small screens it folds into a disclosure at the top.
 */
export function ReleaseRail({ releases, selected, fresh }: RailProps) {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  // Choosing a release closes the disclosure on small screens (state adjusted while rendering).
  const [shown, setShown] = useState(selected)
  if (shown !== selected) {
    setShown(selected)
    setOpen(false)
  }
  const panelId = useId()
  const searchId = useId()
  const matches = useMemo(() => searchReleases(releases, search), [releases, search])
  const groups = useMemo(() => groupReleases(matches, TEXT.undated, TEXT.upcoming), [matches])
  const current = releases.find((release) => release.slug === selected)

  return (
    <nav aria-label={TEXT.railLabel} className="lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:scrollbar-thin">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-left text-sm font-medium text-fg lg:hidden"
      >
        <span>
          {TEXT.railToggle(releases.length)}
          {current && <span className="block text-xs font-normal text-fg-muted">{current.version}</span>}
        </span>
        <ChevronDownIcon aria-hidden="true" className={cn('size-5 shrink-0 text-fg-muted transition-transform', open && 'rotate-180')} />
      </button>
      <div id={panelId} className={cn('mt-3 space-y-4 rounded-lg border border-border bg-surface p-4 lg:mt-0 lg:block', !open && 'max-lg:hidden')}>
        <h2 className="sr-only">{TEXT.railLabel}</h2>
        <div className="space-y-1.5">
          <label htmlFor={searchId} className="text-sm font-medium text-fg">
            {TEXT.searchLabel}
          </label>
          <SearchInput id={searchId} value={query} onChange={setQuery} onSearch={setSearch} debounceMs={150} placeholder={TEXT.searchPlaceholder} autoComplete="off" />
        </div>
        <p role="status" className={search ? 'text-xs text-fg-muted' : 'sr-only'}>
          {search ? TEXT.searchResults(matches.length) : ''}
        </p>
        {groups.length === 0 ? (
          <p className="text-sm text-fg-muted">{TEXT.noMatches}</p>
        ) : (
          <div className="space-y-5">
            {groups.map((year) => (
              <section key={year.key} aria-label={year.label}>
                <h3 className="font-display text-sm font-bold text-fg">{year.label}</h3>
                {year.months.map((month) => (
                  <div key={month.key} className="mt-2">
                    {month.label && <h4 className="mb-1 pl-6 text-xs font-medium text-fg-muted">{month.label}</h4>}
                    {/* The connecting line runs behind the nodes of every release in the month. */}
                    <ol className="relative space-y-1 before:absolute before:top-2 before:bottom-2 before:left-2 before:w-px before:bg-border">
                      {month.releases.map((release) => (
                        <RailEntry key={release.slug} release={release} current={release.slug === selected} fresh={fresh.has(release.slug)} />
                      ))}
                    </ol>
                  </div>
                ))}
              </section>
            ))}
          </div>
        )}
        <div className="border-t border-border pt-3">
          <Legend />
        </div>
      </div>
    </nav>
  )
}
