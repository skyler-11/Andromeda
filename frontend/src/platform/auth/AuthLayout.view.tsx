import type { ReactNode } from 'react'

import { BrandMark, cn, IconTile, ThemeToggle } from '@/platform/ui'
import type { IconComponent } from '@/platform/ui/icon'

import { AUTH_LAYOUT_TEXT } from './auth.messages'

/** A small bento tile under the sign-in card: configured per app in `src/app/brand.ts`. */
export type AuthTile = { title: string; text: string; icon: IconComponent }

type AuthLayoutProps = {
  /** Optional because the forced password change can render before the app name is passed down. */
  appName?: string
  children: ReactNode
  /** Up to three tiles, shown on wide screens only. */
  tiles?: readonly AuthTile[]
  /** Wider card for pages with more to say (e.g. maintenance). */
  size?: 'sm' | 'md'
  /** A panel beside the card on wide screens (under it on small ones), e.g. password tips. */
  aside?: ReactNode
  className?: string
}

const widths = { sm: 'max-w-[26rem]', md: 'max-w-lg' }

function Tiles({ tiles }: { tiles: readonly AuthTile[] }) {
  return (
    <ul aria-label={AUTH_LAYOUT_TEXT.tilesLabel} className="hidden w-full max-w-3xl gap-3 md:grid md:grid-cols-3">
      {tiles.slice(0, 3).map((tile, index) => (
        <li
          key={tile.title}
          // Staggered entrance; the tiles are visible as soon as the animation (or reduced motion) allows.
          style={{ animationDelay: `${120 + index * 80}ms` }}
          className="flex gap-3 rounded-2xl border border-border p-4 surface-frost motion-safe:animate-rise"
        >
          <IconTile icon={tile.icon} size="sm" tint="primary" />
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold text-fg">{tile.title}</p>
            <p className="text-xs text-fg-muted">{tile.text}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

/**
 * The frame of sign-in and the pages around it (set password, maintenance, standalone errors):
 * the page with a starlight glow and a faint gold glow, and one centered frosted card with the
 * brand mark. Optional bento tiles sit under it, or a side panel beside it, on wide screens.
 */
export function AuthLayout({ appName, children, tiles, size = 'sm', aside, className }: AuthLayoutProps) {
  const card = (
    <div
      className={cn(
        'w-full rounded-xl border border-border p-7 shadow-float surface-frost motion-safe:animate-rise sm:p-9',
        widths[size],
        className,
      )}
    >
      {appName && (
        <div className="mb-6 flex justify-center">
          <BrandMark name={appName} size="lg" />
        </div>
      )}
      {children}
    </div>
  )
  return (
    <div className="relative isolate flex min-h-screen flex-col overflow-hidden text-fg auth-glow">
      <div className="absolute top-3 right-3 z-10">
        <ThemeToggle />
      </div>
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-16 sm:py-20">
        {aside ? (
          <div className="flex w-full max-w-4xl flex-col items-center gap-6 lg:flex-row lg:items-stretch lg:justify-center">
            {card}
            <div className="w-full max-w-[26rem] rounded-xl border border-border p-7 surface-frost motion-safe:animate-rise lg:max-w-sm">{aside}</div>
          </div>
        ) : (
          card
        )}
        {tiles && tiles.length > 0 && <Tiles tiles={tiles} />}
      </main>
    </div>
  )
}

/** The large title block of an auth card: hero title, the app line and short help text. */
export function AuthHeading({ title, subtitle, help }: { title: ReactNode; subtitle?: ReactNode; help?: ReactNode }) {
  return (
    <div className="mb-7 space-y-2 text-center">
      <h1 className="text-hero text-fg">{title}</h1>
      {subtitle && <p className="text-base font-medium text-fg">{subtitle}</p>}
      {help && <p className="text-sm text-fg-muted">{help}</p>}
    </div>
  )
}
