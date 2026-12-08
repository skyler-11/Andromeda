import { ArrowRightIcon } from '@heroicons/react/20/solid'
import { LifebuoyIcon, MagnifyingGlassIcon, ShieldCheckIcon } from '@heroicons/react/24/outline'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'

import { Highlighted } from '@/platform/content/Highlighted.view'
import { MarkdownContent } from '@/platform/content/Markdown.view'
import { Breadcrumb, cardClasses, cn, EmptyState, IconTile, PageHeader, SearchInput } from '@/platform/ui'

import { HELP_TEXT as TEXT } from './help.messages'
import { searchHelp, searchTerms, type HelpPage } from './help.search'

const pageLink = (slug: string, query: string) => `/help/${slug}${query ? `?${new URLSearchParams({ q: query })}` : ''}`

/** Arrow keys move between the search box and the result links. */
function useResultKeys(listRef: RefObject<HTMLUListElement | null>, inputRef: RefObject<HTMLInputElement | null>) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const links = Array.from(listRef.current?.querySelectorAll<HTMLAnchorElement>('a') ?? [])
    if (links.length === 0) return
    event.preventDefault()
    const index = links.indexOf(document.activeElement as HTMLAnchorElement)
    if (event.key === 'ArrowDown') links[Math.min(links.length - 1, index + 1)]?.focus()
    else if (index <= 0) inputRef.current?.focus()
    else links[index - 1]?.focus()
  }
}

function TopicCard({ page, query }: { page: HelpPage; query: string }) {
  return (
    <Link to={pageLink(page.slug, query)} className={cn(cardClasses({ interactive: true }), 'group flex items-start gap-4 p-5')}>
      <IconTile icon={page.minRole ? ShieldCheckIcon : LifebuoyIcon} tint={page.minRole ? 'secondary' : 'primary'} />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-fg">{page.title}</span>
        <span className="mt-1 block text-sm text-fg-muted">{page.summary}</span>
      </span>
      <ArrowRightIcon aria-hidden="true" className="mt-1 size-4 shrink-0 text-fg-muted transition-transform group-hover:translate-x-0.5" />
    </Link>
  )
}

function HelpIndex({ pages }: { pages: readonly HelpPage[] }) {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const [text, setText] = useState(query)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const hits = useMemo(() => searchHelp(pages, query), [pages, query])
  const terms = useMemo(() => searchTerms(query), [query])
  const onResultKeys = useResultKeys(listRef, inputRef)

  // "/" jumps to the search box, as on many documentation sites, unless the user is typing.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const search = (value: string) => setParams(value ? { q: value } : {}, { replace: true })
  const everyone = pages.filter((page) => !page.minRole)
  const admin = pages.filter((page) => page.minRole)

  return (
    <div className="space-y-8">
      <PageHeader title={TEXT.title} description={TEXT.description} icon={LifebuoyIcon} />
      <div className="max-w-2xl space-y-2">
        <label htmlFor="help-search" className="text-sm font-medium text-fg">
          {TEXT.searchLabel}
        </label>
        <SearchInput
          id="help-search"
          ref={inputRef}
          value={text}
          onChange={setText}
          onSearch={search}
          debounceMs={150}
          placeholder={TEXT.searchPlaceholder}
          aria-describedby="help-search-hint"
          autoComplete="off"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && text) {
              setText('')
              search('')
            } else onResultKeys(event)
          }}
        />
        <p id="help-search-hint" className="text-sm text-fg-muted">
          {TEXT.searchHint}
        </p>
      </div>
      <p role="status" className={query ? 'text-sm font-medium text-fg-muted' : 'sr-only'}>
        {query ? TEXT.results(hits.length, query) : ''}
      </p>
      {query ? (
        hits.length > 0 ? (
          <ul ref={listRef} aria-label={TEXT.searchLabel} className="space-y-3" onKeyDown={onResultKeys}>
            {hits.map(({ page, snippet }) => (
              <li key={page.slug}>
                <Link to={pageLink(page.slug, query)} className={cn(cardClasses({ interactive: true }), 'block p-5')}>
                  <span className="block font-semibold text-fg">
                    <Highlighted text={page.title} terms={terms} />
                  </span>
                  <span className="mt-1.5 block text-sm leading-6 text-fg-muted">
                    <Highlighted text={snippet} terms={terms} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={MagnifyingGlassIcon} title={TEXT.noResultsTitle} description={TEXT.noResultsHint} />
        )
      ) : (
        <div className="space-y-8">
          {[
            { label: TEXT.everyone, items: everyone },
            { label: TEXT.administration, items: admin },
          ]
            .filter((group) => group.items.length > 0)
            .map((group) => (
              <section key={group.label} className="space-y-3">
                <h2 className="text-lg font-semibold tracking-tight">{group.label}</h2>
                <ul className="grid gap-4 md:grid-cols-2">
                  {group.items.map((page) => (
                    <li key={page.slug}>
                      <TopicCard page={page} query="" />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}
    </div>
  )
}

function HelpArticle({ page }: { page: HelpPage }) {
  const [params] = useSearchParams()
  const query = params.get('q') ?? ''
  const terms = useMemo(() => searchTerms(query), [query])
  return (
    <article className="space-y-6">
      <PageHeader
        eyebrow={
          <Breadcrumb
            items={[{ label: query ? TEXT.backToResults : TEXT.breadcrumb, to: query ? `/help?${new URLSearchParams({ q: query })}` : '/help' }, { label: page.title }]}
          />
        }
        title={page.title}
        description={page.summary}
        icon={page.minRole ? ShieldCheckIcon : LifebuoyIcon}
        tint={page.minRole ? 'secondary' : 'primary'}
      />
      <div className={cn(cardClasses(), 'px-6 py-6 sm:px-8')}>
        <MarkdownContent highlight={terms}>{page.body}</MarkdownContent>
      </div>
    </article>
  )
}

/** `/help` and `/help/:slug`: searchable, role-aware help built from the app's Markdown pages. */
export function HelpCenter({ pages }: { pages: readonly HelpPage[] }) {
  const { slug } = useParams()
  if (!slug) return <HelpIndex pages={pages} />
  const page = pages.find((candidate) => candidate.slug === slug)
  if (!page) {
    return (
      <EmptyState
        icon={LifebuoyIcon}
        title={TEXT.notFoundTitle}
        description={TEXT.notFoundMessage}
        action={
          <Link to="/help" className="font-medium text-accent underline underline-offset-2">
            {TEXT.backToHelp}
          </Link>
        }
      />
    )
  }
  return <HelpArticle key={page.slug} page={page} />
}
