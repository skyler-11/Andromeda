import type { ComponentPropsWithoutRef } from 'react'
import Markdown, { type Components } from 'react-markdown'
import { Link } from 'react-router'

import { cn } from '@/platform/ui'

import { rehypeHighlightTerms } from './highlight'

const linkClass = 'font-medium text-accent underline underline-offset-2 hover:no-underline'

/** react-markdown passes its syntax-tree 
ode to custom components; it must not reach the DOM. */
function withoutNode<P extends { node?: unknown }>(props: P): Omit<P, 'node'> {
  const rest = { ...props }
  delete rest.node
  return rest
}

function MarkdownLink(props: ComponentPropsWithoutRef<'a'> & { node?: unknown }) {
  const { href = '', children, ...rest } = withoutNode(props)
  // In-app paths navigate without a reload; web links open in a new tab; anything else (e.g. a
  // repository-relative file) is shown as plain text, because it would not resolve in the app.
  if (href.startsWith('/') && !href.startsWith('//')) {
    return (
      <Link to={href} className={linkClass}>
        {children}
      </Link>
    )
  }
  if (/^https?:\/\//i.test(href)) {
    return (
      <a href={href} target="_blank" rel="noreferrer noopener" className={linkClass} {...rest}>
        {children}
      </a>
    )
  }
  return <span>{children}</span>
}

// Nested headings start at h2: the page around the Markdown owns the single h1.
const COMPONENTS: Components = {
  h1: (props) => <h2 className="mt-10 text-title text-fg first:mt-0" {...withoutNode(props)} />,
  h2: (props) => <h2 className="mt-10 border-t border-border pt-8 text-title text-fg first:mt-0 first:border-t-0 first:pt-0" {...withoutNode(props)} />,
  h3: (props) => <h3 className="mt-6 text-section text-fg" {...withoutNode(props)} />,
  p: (props) => <p className="mt-3 text-[0.9375rem] leading-7 text-fg" {...withoutNode(props)} />,
  ul: (props) => <ul className="mt-3 list-disc space-y-1.5 pl-6 text-[0.9375rem] text-fg marker:text-fg-muted" {...withoutNode(props)} />,
  ol: (props) => <ol className="mt-3 list-decimal space-y-1.5 pl-6 text-[0.9375rem] text-fg marker:text-fg-muted" {...withoutNode(props)} />,
  li: (props) => <li className="leading-7" {...withoutNode(props)} />,
  a: MarkdownLink,
  strong: (props) => <strong className="font-semibold text-fg" {...withoutNode(props)} />,
  code: (props) => <code className="rounded bg-surface-muted px-1.5 py-0.5 text-[0.85em] [overflow-wrap:anywhere]" {...withoutNode(props)} />,
  pre: (props) => <pre className="mt-3 overflow-x-auto rounded-md border border-border bg-surface-muted p-4 text-sm [&_code]:bg-transparent [&_code]:p-0" {...withoutNode(props)} />,
  blockquote: (props) => <blockquote className="mt-3 border-l-4 border-border-strong pl-4 text-fg-muted" {...withoutNode(props)} />,
  hr: () => <hr className="my-6 border-border" />,
  mark: (props) => <mark className="rounded bg-warning-200 px-0.5 text-neutral-950" {...withoutNode(props)} />,
}

type MarkdownContentProps = {
  children: string
  /** Search terms to mark in the text. */
  highlight?: readonly string[]
  className?: string
}

/**
 * Renders trusted, build-time Markdown (help pages, the changelog) as React elements. Raw HTML is
 * dropped and URLs are sanitised, and nothing goes through innerHTML, so the strict CSP holds.
 * Import it from a lazily loaded page: the Markdown parser is not part of the main bundle.
 */
export function MarkdownContent({ children, highlight = [], className }: MarkdownContentProps) {
  return (
    <div className={cn('max-w-3xl', className)}>
      <Markdown skipHtml components={COMPONENTS} rehypePlugins={[rehypeHighlightTerms(highlight)]}>
        {children}
      </Markdown>
    </div>
  )
}
