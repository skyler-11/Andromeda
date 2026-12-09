import { useEffect } from 'react'

/**
 * The browser tab's title: "{Page} · {App name}", e.g. "Users · Andromeda", or "{Article} · Help ·
 * {App name}" for a nested page. Pages call `useDocumentTitle`; the app shell gives every page the
 * label of its navigation entry as a fallback, so module and feature pages with a nav entry need
 * nothing. When the page unmounts, the title goes back to the next one registered, or to the app
 * name alone.
 */

export const TITLE_SEPARATOR = ' · '

type Entry = { id: number; title: string; fallback: boolean }

let appName = ''
let nextId = 1
const entries: Entry[] = []

/** "{parts…} · {app}", skipping empty parts; the app name alone when there is no page title. */
export function formatDocumentTitle(page: string | readonly string[] | null | undefined, app: string): string {
  const parts = (typeof page === 'string' ? [page] : (page ?? [])).map((part) => part.trim()).filter(Boolean)
  return [...parts, app].filter(Boolean).join(TITLE_SEPARATOR)
}

function apply(): void {
  if (typeof document === 'undefined') return
  // A page's own title beats the shell's fallback; among equals the latest registered wins.
  const current = [...entries].reverse().find((entry) => !entry.fallback) ?? entries.at(-1)
  const title = formatDocumentTitle(current?.title, appName)
  if (title) document.title = title
}

/** The app name that ends every title (App.tsx sets it from the server's metadata). */
export function setDocumentAppName(name: string): void {
  appName = name
  apply()
}

type Options = {
  /** A default that any page's own title overrides (the app shell uses the nav label). */
  fallback?: boolean
}

/**
 * Set the tab title while the calling component is mounted. Pass the page's name, or a list from
 * specific to general (`[article.title, 'Help']`); null or empty sets nothing.
 */
export function useDocumentTitle(title: string | readonly string[] | null | undefined, { fallback = false }: Options = {}): void {
  const parts = typeof title === 'string' ? [title] : (title ?? [])
  const joined = parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(TITLE_SEPARATOR)
  useEffect(() => {
    if (!joined) return
    const entry: Entry = { id: nextId++, title: joined, fallback }
    entries.push(entry)
    apply()
    return () => {
      const index = entries.findIndex((candidate) => candidate.id === entry.id)
      if (index >= 0) entries.splice(index, 1)
      apply()
    }
  }, [joined, fallback])
}
