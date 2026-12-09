import type { Tint } from '@/platform/ui'

import type { ChangeKind, Release } from './changelog'

/** Each kind of change has one tint: its section badge and its dots in the rail. */
export const KIND_TINTS: Record<ChangeKind, Tint> = {
  added: 'success',
  changed: 'primary',
  deprecated: 'warning',
  removed: 'neutral',
  fixed: 'info',
  security: 'danger',
}

export type MonthGroup = { key: string; label: string; releases: Release[] }
export type YearGroup = { key: string; label: string; months: MonthGroup[] }

const UTC_MONTH: Intl.DateTimeFormatOptions = { month: 'long', timeZone: 'UTC' }

/** The release date in the user's locale; dates are calendar days, so they are read as UTC. */
export function formatReleaseDate(date: string): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

/**
 * The rail's groups: year, then month, keeping the file's order (newest first). Releases without
 * a date (the unreleased section, or a heading with no date) form their own group at their place.
 */
export function groupReleases(releases: readonly Release[], undatedLabel: string, unreleasedLabel: string): YearGroup[] {
  const years: YearGroup[] = []
  for (const release of releases) {
    const year = release.date?.slice(0, 4) ?? (release.unreleased ? 'unreleased' : 'undated')
    const yearLabel = release.date ? year : release.unreleased ? unreleasedLabel : undatedLabel
    let yearGroup = years.at(-1)
    if (yearGroup?.key !== year) {
      yearGroup = { key: year, label: yearLabel, months: [] }
      years.push(yearGroup)
    }
    const month = release.date?.slice(0, 7) ?? year
    let monthGroup = yearGroup.months.at(-1)
    if (monthGroup?.key !== month) {
      const label = release.date ? new Date(`${month}-01T00:00:00Z`).toLocaleDateString(undefined, UTC_MONTH) : ''
      monthGroup = { key: month, label, releases: [] }
      yearGroup.months.push(monthGroup)
    }
    monthGroup.releases.push(release)
  }
  return years
}

/** Releases whose version, date, section names or entries contain every word of `query`. */
export function searchReleases(releases: readonly Release[], query: string): Release[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return [...releases]
  return releases.filter((release) => {
    const text = [
      release.version,
      release.date ?? '',
      release.date ? formatReleaseDate(release.date) : '',
      ...release.sections.flatMap((section) => [section.title ?? '', ...section.entries]),
    ]
      .join('\n')
      .toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

/** Entries longer than this (or with more than three lines) start folded, with "Show more". */
export const LONG_ENTRY = 280

export function isLongEntry(entry: string): boolean {
  return entry.length > LONG_ENTRY || entry.split('\n').length > 3
}
