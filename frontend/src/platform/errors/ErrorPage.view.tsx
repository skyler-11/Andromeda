import { ArrowPathIcon, HomeIcon } from '@heroicons/react/20/solid'
import type { ReactNode } from 'react'

import { Button, ButtonLink } from '@/platform/ui'

import { ERROR_ACTIONS, ERROR_PAGES, type ErrorPageText } from './errors.messages'

type ErrorPageProps = {
  text: ErrorPageText
  actions?: ReactNode
  /** Full-screen layout for pages shown outside the app shell. */
  standalone?: boolean
}

/** Shared layout of every error page: status code, one <h1>, explanation and recovery actions. */
export function ErrorPage({ text, actions, standalone = false }: ErrorPageProps) {
  const content = (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-3 py-12 text-center">
      <p aria-hidden="true" className="text-6xl font-bold tracking-tight text-accent">
        {text.code}
      </p>
      <h1 className="text-2xl font-semibold text-fg">{text.title}</h1>
      <p className="text-fg-muted">{text.message}</p>
      {actions && <div className="mt-4 flex flex-wrap justify-center gap-3">{actions}</div>}
    </section>
  )
  if (!standalone) return content
  return <main className="flex min-h-screen items-center justify-center bg-canvas px-4 text-fg">{content}</main>
}

const homeLink = (
  <ButtonLink to="/" icon={HomeIcon}>
    {ERROR_ACTIONS.home}
  </ButtonLink>
)

export function NotFoundPage() {
  return <ErrorPage text={ERROR_PAGES.notFound} actions={homeLink} />
}

export function ForbiddenPage() {
  return <ErrorPage text={ERROR_PAGES.forbidden} actions={homeLink} />
}

export function ServerErrorPage({ onRetry }: { onRetry?: () => void }) {
  return (
    <ErrorPage
      text={ERROR_PAGES.serverError}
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
export function ServiceUnavailablePage({ onRetry, standalone }: { onRetry?: () => void; standalone?: boolean }) {
  return (
    <ErrorPage
      standalone={standalone}
      text={ERROR_PAGES.unavailable}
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
      actions={<ButtonLink to={signInPath}>{ERROR_ACTIONS.signIn}</ButtonLink>}
    />
  )
}
