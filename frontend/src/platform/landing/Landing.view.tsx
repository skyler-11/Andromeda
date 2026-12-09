import { ArrowRightIcon } from '@heroicons/react/20/solid'
import { SparklesIcon } from '@heroicons/react/24/outline'
import { useId, useMemo } from 'react'
import { Navigate } from 'react-router'

import { useAuth } from '@/platform/auth/auth.hook'
import { useDocumentTitle } from '@/platform/layout/documentTitle.hook'
import { MarkdownContent } from '@/platform/content/Markdown.view'
import { Loading } from '@/platform/pages/pages.view'
import { Badge, BrandMark, ButtonLink, cn, IconTile, PAGE_GUTTERS, PAGE_WIDTH, ThemeToggle } from '@/platform/ui'
import { formatReleaseDate, KIND_TINTS } from '@/platform/whatsnew/releases'
import { WHATS_NEW_TEXT } from '@/platform/whatsnew/whatsnew.messages'

import { latestHighlights } from './highlights'
import type { LandingConfig } from './landing'
import { LANDING_HIGHLIGHTS, LANDING_TEXT as TEXT } from './landing.messages'

// Entries are short Markdown; one paragraph each, clamped so a long entry does not stretch the card.
const ENTRY_MARKDOWN = 'max-w-none line-clamp-2 [&>*]:my-0 [&_p]:text-sm [&_p]:leading-6'

/** The latest release on an opaque card: version, date and its first entries with their kind. */
function LatestRelease({ latest }: { latest: NonNullable<ReturnType<typeof latestHighlights>> }) {
  const headingId = useId()
  const { release, highlights } = latest
  return (
    <section
      aria-labelledby={headingId}
      style={{ animationDelay: '120ms' }}
      className="w-full rounded-xl border border-border bg-surface p-5 shadow-float motion-safe:animate-rise sm:p-6"
    >
      <p className="flex items-center gap-2 text-sm font-medium text-accent">
        <SparklesIcon aria-hidden="true" className="size-4 text-gold" />
        {TEXT.whatsNewHeading}
      </p>
      <h2 id={headingId} className="mt-2 text-section text-fg">
        {TEXT.version(release.version)}
      </h2>
      {release.date && (
        <p className="text-sm text-fg-muted">
          {TEXT.released} <time dateTime={release.date}>{formatReleaseDate(release.date)}</time>
        </p>
      )}
      <ul aria-label={TEXT.highlightsLabel} className="mt-4 space-y-3">
        {highlights.map((item, index) => (
          <li key={`${index}-${item.entry.slice(0, 24)}`} className="flex items-start gap-3">
            <Badge tone={item.kind ? KIND_TINTS[item.kind] : 'neutral'} className="mt-0.5 shrink-0">
              {item.kind ? WHATS_NEW_TEXT.kinds[item.kind] : (item.section ?? WHATS_NEW_TEXT.otherSection)}
            </Badge>
            <MarkdownContent className={cn(ENTRY_MARKDOWN, 'min-w-0 text-fg')}>{item.entry}</MarkdownContent>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** A decorative constellation around the brand mark, for when no release notes are shown. */
function Orbit({ appName }: { appName: string }) {
  return (
    <div aria-hidden="true" className="relative mx-auto hidden aspect-square w-full max-w-[22rem] motion-safe:animate-rise sm:block">
      <span className="absolute inset-0 rounded-full border border-border" />
      <span className="absolute inset-[16%] rounded-full border border-accent-hairline" />
      <span className="absolute inset-[32%] rounded-full border border-border" />
      <span className="absolute top-[6%] left-[24%] size-2.5 rounded-full bg-gold" />
      <span className="absolute right-[10%] bottom-[30%] size-2 rounded-full bg-ring" />
      <span className="absolute bottom-[12%] left-[30%] size-1.5 rounded-full bg-ring" />
      <span className="absolute top-[38%] right-[2%] size-1.5 rounded-full bg-gold" />
      <span className="absolute inset-0 flex items-center justify-center motion-safe:animate-float-md">
        <BrandMark name={appName} size="lg" className="size-20 rounded-2xl text-2xl shadow-float" />
      </span>
    </div>
  )
}

type LandingPageProps = {
  appName: string
  config: LandingConfig
  /** The bundled changelog's text; used only when `config.showWhatsNew` is set. */
  changelog?: string
}

/**
 * The optional public landing page (`/welcome`): the app's name and mark, a hero with the headline,
 * a short text and a strong "Sign in", the app's tiles and, if chosen, the latest release. It uses
 * nothing that needs a session; a signed-in visitor goes straight to Home.
 */
export function LandingPage({ appName, config, changelog = '' }: LandingPageProps) {
  useDocumentTitle(TEXT.pageTitle)
  const { state } = useAuth()
  const latest = useMemo(() => (config.showWhatsNew ? latestHighlights(changelog, LANDING_HIGHLIGHTS) : null), [config.showWhatsNew, changelog])
  if (state.status === 'loading') return <Loading />
  if (state.status === 'signedIn') return <Navigate to="/" replace />

  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-hidden text-fg auth-glow">
      <header className={cn(PAGE_WIDTH, PAGE_GUTTERS, 'flex h-16 items-center justify-between gap-3')}>
        <span className="flex min-w-0 items-center gap-2.5">
          <BrandMark name={appName} size="sm" />
          <span className="truncate font-display text-base font-semibold text-fg">{appName}</span>
        </span>
        <ThemeToggle />
      </header>
      <main id="main" className={cn(PAGE_WIDTH, PAGE_GUTTERS, 'flex flex-1 flex-col gap-6 pt-4 pb-12 sm:gap-8 sm:pt-8 sm:pb-16')}>
        <section
          aria-labelledby="landing-heading"
          className="relative isolate grid items-center gap-10 overflow-hidden rounded-2xl border border-border px-6 py-12 hero-glow motion-safe:animate-rise sm:px-10 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)] lg:px-14 lg:py-20"
        >
          {/* A slow drift of light behind the content; only with motion, paused in hidden tabs. */}
          <div aria-hidden="true" className="hero-aurora hidden motion-safe:block motion-safe:animate-aurora" />
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-medium text-accent">
              <SparklesIcon aria-hidden="true" className="size-4 text-gold" />
              {appName}
            </p>
            <h1 id="landing-heading" className="mt-3 max-w-3xl text-hero text-balance text-fg">
              {config.headline}
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-fg sm:text-lg sm:leading-8">{config.text}</p>
            <div className="mt-8 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-4">
              <ButtonLink to="/login" size="lg" className="min-w-40 justify-center">
                {TEXT.signIn}
                <ArrowRightIcon aria-hidden="true" className="size-4" />
              </ButtonLink>
              <p className="text-sm text-fg">{TEXT.signInHint}</p>
            </div>
          </div>
          {latest ? <LatestRelease latest={latest} /> : <Orbit appName={appName} />}
        </section>
        {config.tiles.length > 0 && (
          <ul aria-label={TEXT.tilesLabel} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {config.tiles.map((tile, index) => (
              <li
                key={tile.title}
                // Staggered entrance; visible as soon as the animation (or reduced motion) allows.
                style={{ animationDelay: `${160 + index * 80}ms` }}
                className="flex gap-4 rounded-2xl border border-border p-5 surface-frost motion-safe:animate-rise"
              >
                <IconTile icon={tile.icon} tint="primary" />
                <div className="min-w-0 space-y-1">
                  <p className="font-semibold text-fg">{tile.title}</p>
                  <p className="text-sm text-fg-muted">{tile.text}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}
