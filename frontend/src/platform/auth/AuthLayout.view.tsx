import { useContext, type ReactNode } from 'react'

import { BrandMark, cn, ThemeToggle } from '@/platform/ui'

import { AuthPanelContext } from './authPanel'

type AuthLayoutProps = {
  /** Optional because the startup error renders before the app's name is known. */
  appName?: string
  children: ReactNode
  /** Wider content for pages with more to say (e.g. maintenance). */
  size?: 'sm' | 'md'
  /** A panel under the form, e.g. password tips. */
  aside?: ReactNode
  className?: string
}

const widths = { sm: 'max-w-[26rem]', md: 'max-w-md' }

/**
 * The frame of sign-in and the pages around it (set password, forced password change, maintenance,
 * standalone errors). Wide screens split it: the brand panel (the app's icon, name, tagline and
 * footer from `src/app/brand.ts` on the top bar's gradient) takes the room left by a form column
 * of 26 to 36rem, about 70/30 on common desktops. Narrow screens show the panel as a band on top.
 */
export function AuthLayout({ appName, children, size = 'sm', aside, className }: AuthLayoutProps) {
  const { tagline, footer } = useContext(AuthPanelContext)
  return (
    <div className="grid min-h-screen text-fg lg:grid-cols-[minmax(0,1fr)_clamp(26rem,30vw,36rem)]">
      <header className="relative isolate flex flex-col overflow-hidden px-6 py-7 brand-panel sm:px-10 sm:py-9 lg:min-h-screen lg:px-14 lg:py-12 xl:px-20">
        {/* Two faint orbits, like the paths around a galaxy. */}
        <div aria-hidden="true" className="pointer-events-none absolute -top-32 -right-32 size-96 rounded-full border border-white/15" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-56 -left-24 size-[34rem] rounded-full border border-white/10" />
        <div className="relative flex items-center gap-4 motion-safe:animate-rise sm:gap-6 lg:my-auto">
          <BrandMark name={appName ?? ''} size="lg" className="drop-shadow-xl sm:size-16 lg:size-24 lg:rounded-2xl" />
          {(appName || tagline) && (
            <div className="min-w-0">
              {appName && <p className="font-display text-2xl font-bold tracking-tight sm:text-3xl lg:text-5xl">{appName}</p>}
              {tagline && <p className="mt-2 hidden max-w-xl text-base text-fg-muted sm:block lg:mt-3 lg:text-lg">{tagline}</p>}
            </div>
          )}
        </div>
        {footer && <p className="relative hidden text-xs tracking-wide text-fg-muted lg:block">{footer}</p>}
      </header>
      <main className="relative flex flex-col items-center justify-center px-6 py-12 auth-glow sm:px-10 lg:min-h-screen lg:px-12">
        <div className="absolute top-3 right-3 z-10">
          <ThemeToggle />
        </div>
        <div className={cn('w-full motion-safe:animate-rise', widths[size], className)}>{children}</div>
        {aside && (
          <div className={cn('mt-8 w-full rounded-xl border border-border p-6 surface-frost motion-safe:animate-rise', widths[size])}>{aside}</div>
        )}
      </main>
    </div>
  )
}

/** The large title block of an auth form: hero title, the app line and short help text. */
export function AuthHeading({ title, subtitle, help }: { title: ReactNode; subtitle?: ReactNode; help?: ReactNode }) {
  return (
    <div className="mb-8 space-y-2">
      <h1 className="text-hero text-fg">{title}</h1>
      {subtitle && <p className="text-base font-medium text-fg">{subtitle}</p>}
      {help && <p className="text-sm text-fg-muted">{help}</p>}
    </div>
  )
}
