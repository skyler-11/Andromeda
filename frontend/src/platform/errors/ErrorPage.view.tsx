import { ArrowPathIcon, HomeIcon } from '@heroicons/react/20/solid'
import {
  ClockIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline'
import type { ReactNode } from 'react'

import { useDocumentTitle } from '@/platform/layout/documentTitle.hook'
import { AuthLayout } from '@/platform/auth/AuthLayout.view'
import { Button, ButtonLink, ErrorReference, IconTile, type Tint } from '@/platform/ui'
import type { IconComponent } from '@/platform/ui/icon'

import { ERROR_ACTIONS, ERROR_PAGES, type ErrorPageText } from './errors.messages'

type ErrorPageProps = {
  text: ErrorPageText
  icon: IconComponent
  /** Neutral unless the page reports a failure (danger) or an outage (warning). */
  tint?: Tint
  actions?: ReactNode
  /** The failed request's (or the error report's) ID, to quote to support. */
  reference?: string | null
  /** Full-screen layout (the sign-in frame) for pages shown outside the app shell. */
  standalone?: boolean
}

/** Shared layout of every error page: the status code, one <h1>, an explanation, actions and a reference. */
export function ErrorPage({ text, icon, tint = 'neutral', actions, reference, standalone = false }: ErrorPageProps) {
  useDocumentTitle(text.title)
  const content = (
    <section className="mx-auto flex max-w-md flex-col items-center text-center">
      <IconTile icon={icon} tint={tint} size="lg" />
      {/* Decorative: the heading says it in words. */}
      <p aria-hidden="true" className="mt-5 text-sm font-medium tracking-wide text-fg-muted tabular-nums">
        {text.code}
      </p>
      <h1 className="mt-1 text-title text-fg">{text.title}</h1>
      <p className="mt-2 text-fg-muted">{text.message}</p>
      {actions && <div className="mt-7 flex flex-wrap justify-center gap-2">{actions}</div>}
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
  return <ErrorPage text={ERROR_PAGES.notFound} icon={MagnifyingGlassIcon} actions={homeLink} />
}

export function ForbiddenPage() {
  return <ErrorPage text={ERROR_PAGES.forbidden} icon={LockClosedIcon} actions={homeLink} />
}

export function ServerErrorPage({ onRetry, reference, standalone }: { onRetry?: () => void; reference?: string | null; standalone?: boolean }) {
  return (
    <ErrorPage
      text={ERROR_PAGES.serverError}
      icon={ExclamationTriangleIcon}
      tint="danger"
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
export function ServiceUnavailablePage({ onRetry, standalone, reference }: { onRetry?: () => void; standalone?: boolean; reference?: string | null }) {
  return (
    <ErrorPage
      standalone={standalone}
      text={ERROR_PAGES.unavailable}
      icon={WrenchScrewdriverIcon}
      tint="warning"
      reference={reference}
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

export function SessionExpiredPage({ signInPath = '/login' }: { signInPath?: string }) {
  return (
    <ErrorPage
      standalone
      text={ERROR_PAGES.sessionExpired}
      icon={ClockIcon}
      actions={<ButtonLink to={signInPath}>{ERROR_ACTIONS.signIn}</ButtonLink>}
    />
  )
}
