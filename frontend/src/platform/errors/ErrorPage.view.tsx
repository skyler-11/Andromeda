import { ArrowPathIcon, HomeIcon } from '@heroicons/react/20/solid'
import {
  ClockIcon,
  ExclamationTriangleIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  WrenchScrewdriverIcon,
} from '@heroicons/react/24/outline'
import type { ReactNode } from 'react'

import { Button, ButtonLink, cn, IconTile, tintClass, type Tint } from '@/platform/ui'
import type { IconComponent } from '@/platform/ui/icon'

import { ERROR_ACTIONS, ERROR_PAGES, type ErrorPageText } from './errors.messages'

type ErrorPageProps = {
  text: ErrorPageText
  icon: IconComponent
  tint?: Tint
  actions?: ReactNode
  /** Full-screen layout for pages shown outside the app shell. */
  standalone?: boolean
}

/** Shared layout of every error page: large tinted status code, one <h1>, explanation and actions. */
export function ErrorPage({ text, icon, tint = 'primary', actions, standalone = false }: ErrorPageProps) {
  const content = (
    <section className="relative mx-auto flex max-w-xl flex-col items-center px-4 py-14 text-center">
      {/* Decorative: the numeral and its glow carry no information beyond the heading. */}
      <div aria-hidden="true" className="relative flex items-center justify-center">
        <div className={cn('absolute size-56 rounded-full bg-(--tint-tile) opacity-80 blur-2xl', tintClass[tint])} />
        <p className="relative bg-linear-135 from-(--app-display-from) to-(--app-display-to) bg-clip-text text-8xl font-black tracking-tighter text-transparent sm:text-9xl">
          {text.code}
        </p>
      </div>
      <IconTile icon={icon} tint={tint} size="lg" className="relative -mt-6 elevate-lg ring-4 ring-canvas" />
      <h1 className="mt-6 text-2xl font-bold tracking-tight text-fg sm:text-3xl">{text.title}</h1>
      <p className="mt-2 text-fg-muted">{text.message}</p>
      {actions && <div className="mt-8 flex flex-wrap justify-center gap-3">{actions}</div>}
    </section>
  )
  if (!standalone) return content
  return <main className="flex min-h-screen items-center justify-center px-4 text-fg">{content}</main>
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
  return <ErrorPage text={ERROR_PAGES.forbidden} icon={LockClosedIcon} tint="secondary" actions={homeLink} />
}

export function ServerErrorPage({ onRetry }: { onRetry?: () => void }) {
  return (
    <ErrorPage
      text={ERROR_PAGES.serverError}
      icon={ExclamationTriangleIcon}
      tint="danger"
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
      icon={WrenchScrewdriverIcon}
      tint="warning"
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
