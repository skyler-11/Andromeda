import { ArrowPathIcon, HomeIcon } from '@heroicons/react/20/solid'
import type { ReactNode } from 'react'

import { useDocumentTitle } from '@/platform/layout/documentTitle.hook'
import { AuthLayout } from '@/platform/auth/AuthLayout.view'
import { useServerBack } from '@/platform/connection/connection.hook'
import { Button, ButtonLink, ErrorReference, IconTile, Spinner, type Tint } from '@/platform/ui'
import type { IconComponent } from '@/platform/ui/icon'

import { ErrorScene } from './ErrorScene.view'
import type { SceneKind } from './scenes'
import { ERROR_ACTIONS, ERROR_PAGES, type ErrorPageText } from './errors.messages'

type ErrorPageProps = {
  text: ErrorPageText
  /** The platform pages show a scene; an app page may show an icon tile instead. */
  scene?: SceneKind
  icon?: IconComponent
  /** The icon tile's colour: neutral unless the page reports a failure (danger) or an outage (warning). */
  tint?: Tint
  actions?: ReactNode
  /** A live progress note under the actions, e.g. that the page continues by itself. */
  status?: string
  /** The failed request's (or the error report's) ID, to quote to support. */
  reference?: string | null
  /** Full-screen layout (the sign-in frame) for pages shown outside the app shell. */
  standalone?: boolean
}

/** Shared layout of every error page: a scene, the status code, one <h1>, an explanation, actions and a reference. */
export function ErrorPage({ text, scene, icon, tint = 'neutral', actions, status, reference, standalone = false }: ErrorPageProps) {
  useDocumentTitle(text.title)
  const content = (
    <section className="mx-auto flex max-w-md flex-col items-center text-center motion-safe:animate-rise">
      {scene ? <ErrorScene kind={scene} /> : icon && <IconTile icon={icon} tint={tint} size="lg" />}
      {/* Decorative: the heading says it in words. */}
      <p aria-hidden="true" className="mt-5 text-sm font-medium tracking-[0.2em] text-accent tabular-nums">
        {text.code}
      </p>
      <h1 className="mt-1 text-title text-fg">{text.title}</h1>
      <p className="mt-2 text-fg-muted">{text.message}</p>
      {actions && <div className="mt-7 flex flex-wrap justify-center gap-2">{actions}</div>}
      {status && (
        <p role="status" className="mt-5 flex items-center gap-2 text-sm text-fg-muted">
          <Spinner size="sm" label={null} />
          {status}
        </p>
      )}
      {reference && <ErrorReference value={reference} className="mt-6" />}
    </section>
  )
  if (standalone) return <AuthLayout>{content}</AuthLayout>
  return <div className="py-12 sm:py-20">{content}</div>
}

const homeLink = (
  <ButtonLink to="/" icon={HomeIcon}>
    {ERROR_ACTIONS.home}
  </ButtonLink>
)

export function NotFoundPage() {
  return <ErrorPage text={ERROR_PAGES.notFound} scene="lost" actions={homeLink} />
}

export function ForbiddenPage() {
  return <ErrorPage text={ERROR_PAGES.forbidden} scene="locked" actions={homeLink} />
}

export function ServerErrorPage({ onRetry, reference, standalone }: { onRetry?: () => void; reference?: string | null; standalone?: boolean }) {
  return (
    <ErrorPage
      text={ERROR_PAGES.serverError}
      scene="broken"
      reference={reference}
      standalone={standalone}
      actions={
        <>
          {onRetry && (
            <Button icon={ArrowPathIcon} onClick={onRetry}>
              {ERROR_ACTIONS.retry}
            </Button>
          )}
          <ButtonLink to="/" variant={onRetry ? 'outline' : 'primary'} icon={HomeIcon}>
            {ERROR_ACTIONS.home}
          </ButtonLink>
        </>
      }
    />
  )
}

/** Without a router (e.g. at startup) pass only `onRetry`; the home link needs routing. */
export function ServiceUnavailablePage({
  onRetry,
  onBack,
  standalone,
  reference,
}: {
  onRetry?: () => void
  /** Called once the server and its database answer again; the page says it will continue by itself. */
  onBack?: () => void
  standalone?: boolean
  reference?: string | null
}) {
  useServerBack(onBack !== undefined, () => onBack?.())
  return (
    <ErrorPage
      standalone={standalone}
      text={ERROR_PAGES.unavailable}
      scene="offline"
      reference={reference}
      status={onBack && ERROR_ACTIONS.autoContinue}
      actions={
        onRetry && (
          <Button icon={ArrowPathIcon} onClick={onRetry}>
            {ERROR_ACTIONS.retry}
          </Button>
        )
      }
    />
  )
}
