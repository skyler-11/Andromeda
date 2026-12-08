import type { ElementContent, Root, RootContent } from 'hast'

/** Escape a search term for use inside a RegExp. */
export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** A case-insensitive pattern matching any of the terms, longest first; null when there are none. */
export function termsPattern(terms: readonly string[]): RegExp | null {
  const cleaned = [...new Set(terms.map((term) => term.trim()).filter(Boolean))].sort((a, b) => b.length - a.length)
  return cleaned.length ? new RegExp(`(${cleaned.map(escapeRegExp).join('|')})`, 'gi') : null
}

type Parent = { children: (RootContent | ElementContent)[] }

function highlightChildren(parent: Parent, pattern: RegExp): void {
  parent.children = parent.children.flatMap((child): (RootContent | ElementContent)[] => {
    if (child.type === 'element') {
      if (child.tagName !== 'mark') highlightChildren(child, pattern)
      return [child]
    }
    if (child.type !== 'text') return [child]
    const parts = child.value.split(pattern)
    if (parts.length === 1) return [child]
    // split() with a capturing group puts the matches at odd indexes.
    return parts.flatMap((part, index): ElementContent[] => {
      if (part === '') return []
      if (index % 2 === 0) return [{ type: 'text', value: part }]
      return [{ type: 'element', tagName: 'mark', properties: {}, children: [{ type: 'text', value: part }] }]
    })
  })
}

/** Rehype plugin: wrap every match of `terms` in <mark>, e.g. help-search hits on the opened page. */
export function rehypeHighlightTerms(terms: readonly string[]) {
  return () => (tree: Root) => {
    const pattern = termsPattern(terms)
    if (pattern) highlightChildren(tree, pattern)
  }
}
