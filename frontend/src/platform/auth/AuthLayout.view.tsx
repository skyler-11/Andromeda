import type { ReactNode } from 'react'

import { BrandMark, cn, ThemeToggle } from '@/platform/ui'

import { AUTH_LAYOUT_TEXT } from './auth.messages'

const brandPanel = 'bg-linear-135 from-(--app-header-from) to-(--app-header-to) text-on-header [--app-ring:var(--app-on-header)]'

/** Decorative rings in the brand panel; kept to the corners, away from the text. */
function Rings() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -top-24 -right-24 size-80 rounded-full border-[40px] border-white/8" />
      <div className="absolute -bottom-32 -left-20 size-96 rounded-full border-[56px] border-white/6" />
    </div>
  )
}

/**
 * Signed-out and pre-app pages: brand panel beside the form on wide screens, a brand band above
 * it on small ones. `appName` is optional because the forced password change can render before
 * the app name is passed down.
 */
export function AuthLayout({ appName, children }: { appName?: string; children: ReactNode }) {
  return (
    <main className="relative grid min-h-screen bg-canvas text-fg lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className={cn('relative flex items-center overflow-hidden px-6 py-10 lg:px-14', brandPanel)}>
        <Rings />
        <div className="absolute top-3 right-3 lg:hidden">
          <ThemeToggle variant="inverse" />
        </div>
        <div className="relative space-y-5">
          {appName && <BrandMark name={appName} size="lg" variant="glass" />}
          {appName && <p className="text-3xl font-bold tracking-tight lg:text-4xl">{appName}</p>}
          <p className="max-w-sm text-base font-medium lg:text-lg">{AUTH_LAYOUT_TEXT.tagline}</p>
          <p className="max-w-sm text-sm max-lg:hidden">{AUTH_LAYOUT_TEXT.secure}</p>
        </div>
      </section>
      <section className="relative flex items-start justify-center px-4 pb-12 lg:items-center lg:py-12">
        <div className="absolute top-3 right-3 max-lg:hidden">
          <ThemeToggle />
        </div>
        <div className="-mt-6 w-full max-w-md animate-page-in rounded-3xl border border-border bg-surface p-7 elevate-2xl sm:p-9 lg:mt-0">
          {children}
        </div>
      </section>
    </main>
  )
}
