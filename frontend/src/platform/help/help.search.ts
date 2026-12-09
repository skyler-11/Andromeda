import type { Role } from '@/platform/auth/auth.api'
import { hasRole } from '@/platform/auth/roles'

/** One help page: Markdown written by the app, plus who may see it. */
export type HelpPage = {
  slug: string
  title: string
  /** One line for the page list. */
  summary: string
  /** Markdown, without the title heading. */
  body: string
  /** Lowest role that sees the page; everyone when omitted. */
  minRole?: Role
  /** Shown only while this backend module is enabled. */
  module?: string
}

export type HelpHit = { page: HelpPage; score: number; snippet: string }

/** A help page as written: Markdown whose first line is `# Title`, plus who may see it. */
export type HelpSource = Omit<HelpPage, 'title' | 'body'> & { markdown: string }

/** Split the `# Title` line from the rest of the Markdown. */
export function helpPageFrom({ markdown, ...entry }: HelpSource): HelpPage {
  const [first = '', ...rest] = markdown.split('\n')
  return { ...entry, title: first.replace(/^#\s+/, '').trim(), body: rest.join('\n').trim() }
}

/** Pages this user may see: role and enabled modules. Hiding is a convenience, not security. */
export function visibleHelpPages(pages: readonly HelpPage[], role: Role, modules: readonly string[]): HelpPage[] {
  const enabled = new Set(modules)
  return pages.filter((page) => (!page.minRole || hasRole(role, page.minRole)) && (!page.module || enabled.has(page.module)))
}

/** Markdown reduced to readable text for searching and snippets. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```\w*/g, ' '))
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Lower-case words of a query, at most eight. */
export function searchTerms(query: string): string[] {
  return [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))].slice(0, 8)
}

const SNIPPET_BEFORE = 50
const SNIPPET_LENGTH = 170

function snippetAround(text: string, terms: readonly string[]): string {
  const lower = text.toLowerCase()
  const positions = terms.map((term) => lower.indexOf(term)).filter((index) => index >= 0)
  const first = positions.length ? Math.min(...positions) : 0
  let start = Math.max(0, first - SNIPPET_BEFORE)
  if (start > 0) start = text.indexOf(' ', start) + 1 || start
  let end = Math.min(text.length, start + SNIPPET_LENGTH)
  if (end < text.length) end = text.lastIndexOf(' ', end) > start ? text.lastIndexOf(' ', end) : end
  return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`
}

const count = (haystack: string, needle: string) => haystack.split(needle).length - 1

/**
 * Pages containing every term in the title, summary or text, best first: title hits weigh most.
 * An empty query returns nothing; the page list shows instead.
 */
export function searchHelp(pages: readonly HelpPage[], query: string): HelpHit[] {
  const terms = searchTerms(query)
  if (terms.length === 0) return []
  return pages
    .map((page) => {
      const title = page.title.toLowerCase()
      const text = plainText(page.body)
      const haystack = `${title} ${page.summary.toLowerCase()} ${text.toLowerCase()}`
      if (!terms.every((term) => haystack.includes(term))) return null
      const score = terms.reduce((total, term) => total + 10 * count(title, term) + count(haystack, term), 0)
      return { page, score, snippet: snippetAround(text, terms) }
    })
    .filter((hit): hit is HelpHit => hit !== null)
    .sort((a, b) => b.score - a.score || a.page.title.localeCompare(b.page.title))
}
