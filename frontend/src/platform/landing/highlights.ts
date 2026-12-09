import { parseChangelog, type ChangeKind, type Release } from '@/platform/whatsnew/changelog'

export type Highlight = { kind: ChangeKind | null; section: string | null; entry: string }

/** The newest released version (never "Unreleased") and its first few entries, in file order. */
export function latestHighlights(changelog: string, count: number): { release: Release; highlights: Highlight[] } | null {
  const release = parseChangelog(changelog).find((candidate) => !candidate.unreleased)
  if (!release) return null
  const highlights = release.sections
    .flatMap((section) => section.entries.map((entry) => ({ kind: section.kind, section: section.title, entry })))
    .slice(0, count)
  return { release, highlights }
}
