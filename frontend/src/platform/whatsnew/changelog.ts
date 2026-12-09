/**
 * The user-facing part of a Keep a Changelog file (https://keepachangelog.com/en/1.1.0/): one
 * release per `## [version] - YYYY-MM-DD` heading, with its `### Added`, `### Changed` ...
 * sections and their list entries. The preamble is written for developers and is skipped, as are
 * link definitions and releases with nothing in them (a bare "Unreleased").
 *
 * The parser is forgiving: headings without brackets or dates, other dashes, unknown section
 * names and entries outside a section all still show; an impossible date reads as undated.
 */

export const CHANGE_KINDS = ['added', 'changed', 'deprecated', 'removed', 'fixed', 'security'] as const
export type ChangeKind = (typeof CHANGE_KINDS)[number]

export type ReleaseSection = {
  /** A Keep a Changelog kind, or null for another heading or entries outside any section. */
  kind: ChangeKind | null
  /** The heading as written; null for entries directly under the release heading. */
  title: string | null
  /** Markdown of each entry, without the list marker. */
  entries: string[]
}

export type Release = {
  /** As written, e.g. "1.2.0" or "Unreleased". */
  version: string
  /** Its address: `/whats-new/<slug>`. */
  slug: string
  /** ISO date (YYYY-MM-DD) or null when missing or impossible. */
  date: string | null
  unreleased: boolean
  sections: ReleaseSection[]
  /** The kinds of change it contains, in Keep a Changelog order. */
  kinds: ChangeKind[]
}

export const UNRELEASED_SLUG = 'unreleased'

const RELEASE_HEADING = /^##\s+(?!#)(.+?)\s*$/
const SECTION_HEADING = /^###\s+(.+?)\s*$/
const LINK_DEFINITION = /^\s{0,3}\[[^\]]+\]:\s*\S+/
const LIST_ITEM = /^[-*+]\s+(.*)$/
// "[1.2.0] - 2026-11-30", "1.2.0 – 2026-11-30", "[1.2.0]", "[1.2.0] - 2026-11-30 [YANKED]".
const VERSION_AND_DATE = /^\[?([^\]]+?)\]?(?:\s*[-–—]\s*(\d{4}-\d{2}-\d{2}))?(?:\s+\[YANKED\])?$/i

function validDate(value: string | undefined): string | null {
  if (!value) return null
  const [year = 0, month = 0, day = 0] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return real ? value : null
}

function slugOf(version: string): string {
  const slug = version
    .toLowerCase()
    .replace(/^v(?=\d)/, '')
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9.+-]/g, '')
  return slug || 'release'
}

function kindOf(title: string): ChangeKind | null {
  const name = title.trim().toLowerCase()
  return CHANGE_KINDS.find((kind) => kind === name) ?? null
}

type Draft = { version: string; date: string | null; sections: ReleaseSection[] }

/** Append a line to the release being read: a new entry, or the continuation of the last one. */
function addLine(draft: Draft, line: string): void {
  if (line.trim() === '') return
  let section = draft.sections.at(-1)
  if (!section) {
    section = { kind: null, title: null, entries: [] }
    draft.sections.push(section)
  }
  const item = LIST_ITEM.exec(line)
  const continuation = /^(\s{2,}|\t)/.test(line) && section.entries.length > 0
  if (item) section.entries.push(item[1] ?? '')
  else if (continuation) section.entries[section.entries.length - 1] += `\n${line.replace(/^(\s{2}|\t)/, '')}`
  else section.entries.push(line.trim())
}

function finish(draft: Draft, slugs: Set<string>): Release | null {
  const sections = draft.sections.filter((section) => section.entries.some((entry) => entry.trim() !== ''))
  if (sections.length === 0) return null
  const unreleased = draft.version.toLowerCase() === UNRELEASED_SLUG
  let slug = unreleased ? UNRELEASED_SLUG : slugOf(draft.version)
  // Two headings for the same version still get an address each.
  for (let index = 2; slugs.has(slug); index += 1) slug = `${slugOf(draft.version)}-${index}`
  slugs.add(slug)
  const present = new Set(sections.map((section) => section.kind))
  return {
    version: unreleased ? 'Unreleased' : draft.version,
    slug,
    date: unreleased ? null : draft.date,
    unreleased,
    sections,
    kinds: CHANGE_KINDS.filter((kind) => present.has(kind)),
  }
}

/** Releases in file order (newest first, as Keep a Changelog writes them). */
export function parseChangelog(markdown: string): Release[] {
  const releases: Release[] = []
  const slugs = new Set<string>()
  let draft: Draft | null = null
  let fenced = false
  for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*```/.test(line)) fenced = !fenced
    const release = fenced ? null : RELEASE_HEADING.exec(line)
    if (release) {
      if (draft) {
        const done = finish(draft, slugs)
        if (done) releases.push(done)
      }
      const heading = (release[1] ?? '').trim()
      const match = VERSION_AND_DATE.exec(heading)
      draft = { version: (match?.[1] ?? heading).trim(), date: validDate(match?.[2]), sections: [] }
      continue
    }
    if (!draft || (!fenced && LINK_DEFINITION.test(line))) continue
    const section = fenced ? null : SECTION_HEADING.exec(line)
    if (section) {
      const title = (section[1] ?? '').trim()
      draft.sections.push({ kind: kindOf(title), title, entries: [] })
      continue
    }
    addLine(draft, line)
  }
  if (draft) {
    const done = finish(draft, slugs)
    if (done) releases.push(done)
  }
  return releases
}

/** -1, 0 or 1 for two dotted version numbers ("v1.10.0" > "1.9.2"); null when either is not one. */
export function compareVersions(a: string, b: string): number | null {
  const parse = (value: string) => /^v?(\d+(?:\.\d+)*)/.exec(value.trim())?.[1]?.split('.').map(Number)
  const left = parse(a)
  const right = parse(b)
  if (!left || !right) return null
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0)
    if (difference !== 0) return Math.sign(difference)
  }
  return 0
}

/**
 * Slugs of the releases that are new since the version this browser last saw: those above it.
 * On a first visit (nothing seen) only the newest release counts as new. The unreleased section
 * is never "new": it changes without a version.
 */
export function newSince(releases: readonly Release[], lastSeen: string | null): Set<string> {
  const released = releases.filter((release) => !release.unreleased)
  if (lastSeen === null) return new Set(released.slice(0, 1).map((release) => release.slug))
  return new Set(released.filter((release) => (compareVersions(release.version, lastSeen) ?? 0) > 0).map((release) => release.slug))
}
