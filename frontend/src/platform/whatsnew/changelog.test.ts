import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

import { compareVersions, newSince, parseChangelog } from './changelog'

const FIXTURE = readFileSync(resolve('src/test/fixtures/CHANGELOG.fixture.md'), 'utf8')

describe('changelog parser', () => {
  it('reads every release of a Keep a Changelog file, newest first, without the preamble or link definitions', () => {
    const releases = parseChangelog(FIXTURE)
    expect(releases.map((release) => [release.version, release.slug, release.date])).toEqual([
      ['Unreleased', 'unreleased', null],
      ['1.3.0', '1.3.0', '2027-02-14'],
      ['1.2.1', '1.2.1', '2027-01-20'],
      ['1.2.0', '1.2.0', '2026-11-30'],
      ['1.0.0', '1.0.0', '2026-09-01'],
    ])
    expect(JSON.stringify(releases)).not.toContain('example.test')
    expect(JSON.stringify(releases)).not.toContain('Test fixture')
  })

  it('splits sections by kind and keeps the order of Keep a Changelog in `kinds`', () => {
    const [, latest, fix, older] = parseChangelog(FIXTURE)
    expect(latest?.sections.map((section) => [section.kind, section.title, section.entries.length])).toEqual([
      ['added', 'Added', 2],
      ['changed', 'Changed', 1],
      ['security', 'Security', 1],
    ])
    expect(latest?.kinds).toEqual(['added', 'changed', 'security'])
    expect(fix?.kinds).toEqual(['fixed'])
    expect(older?.kinds).toEqual(['added', 'deprecated', 'removed'])
    expect(latest?.sections[0]?.entries[0]).toBe('**Bulk approval**: administrators can approve several pending requests at once from the review list.')
  })

  it('joins an entry that continues on indented lines', () => {
    const entry = parseChangelog(FIXTURE)[2]?.sections[0]?.entries[1] ?? ''
    expect(entry.startsWith('The requests list kept an old filter')).toBe(true)
    expect(entry).toContain('\nfrom the defaults for each person')
    expect(entry.endsWith('search box is empty.')).toBe(true)
  })

  it('marks the unreleased section and drops it when it is empty', () => {
    expect(parseChangelog(FIXTURE)[0]).toMatchObject({ unreleased: true, date: null, kinds: ['added'] })
    expect(parseChangelog('# Changelog\n\nNothing yet.\n\n## [Unreleased]\n')).toEqual([])
    expect(parseChangelog('## [Unreleased]\n\n### Added\n\n## [1.0.0] - 2026-01-02\n\n- One.\n').map((release) => release.slug)).toEqual(['1.0.0'])
  })

  it('accepts headings without brackets, other dashes, a v prefix and yanked releases', () => {
    const releases = parseChangelog(
      ['## 2.0.0 – 2027-05-01', '- En dash.', '## [v1.9.0] — 2027-04-01 [YANKED]', '- Yanked.', '## 1.8.0', '- No date.'].join('\n'),
    )
    expect(releases.map((release) => [release.version, release.slug, release.date])).toEqual([
      ['2.0.0', '2.0.0', '2027-05-01'],
      ['v1.9.0', '1.9.0', '2027-04-01'],
      ['1.8.0', '1.8.0', null],
    ])
  })

  it('copes with malformed input instead of failing', () => {
    expect(parseChangelog('')).toEqual([])
    expect(parseChangelog('Just some text.\n- And a list.')).toEqual([])
    const [odd, twin, impossible] = parseChangelog(
      [
        '## Spring cleanup!',
        'A paragraph, not a list.',
        '### Improvements',
        '* Star bullets work.',
        '```',
        '## not a heading inside code',
        '```',
        '## [1.0.0] - 2026-02-30',
        '- First.',
        '## [1.0.0] - 2026-02-28',
        '- Again.',
      ].join('\r\n'),
    )
    expect(odd).toMatchObject({ version: 'Spring cleanup!', slug: 'spring-cleanup', date: null, kinds: [] })
    expect(odd?.sections.map((section) => [section.kind, section.title, section.entries[0]])).toEqual([
      [null, null, 'A paragraph, not a list.'],
      [null, 'Improvements', 'Star bullets work.'],
    ])
    // An impossible date reads as undated; a repeated version still gets its own address.
    expect(twin).toMatchObject({ slug: '1.0.0', date: null })
    expect(impossible).toMatchObject({ slug: '1.0.0-2', date: '2026-02-28' })
  })

  it('compares dotted versions numerically', () => {
    expect(compareVersions('1.10.0', '1.9.2')).toBe(1)
    expect(compareVersions('v1.2', '1.2.0')).toBe(0)
    expect(compareVersions('1.2.0', '1.2.1')).toBe(-1)
    expect(compareVersions('Unreleased', '1.0.0')).toBeNull()
  })

  it('marks releases after the last version seen as new, and only the newest on a first visit', () => {
    const releases = parseChangelog(FIXTURE)
    expect([...newSince(releases, '1.2.0')]).toEqual(['1.3.0', '1.2.1'])
    expect([...newSince(releases, null)]).toEqual(['1.3.0'])
    expect([...newSince(releases, '1.3.0')]).toEqual([])
    expect([...newSince(releases, 'not-a-version')]).toEqual([])
  })
})
