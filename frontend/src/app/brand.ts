/*
 * This app's brand content, next to brand.css (its colours). Edit these when re-branding.
 *
 * SIGN_IN_TILES: up to three small tiles under the sign-in card on wide screens (hidden on
 * narrow ones). Each has a title, one line of text and an icon from @heroicons/react/24/outline.
 * Use [] to show none. Keep the text short and true for every user who can reach the page.
 *
 * LANDING: an optional public landing page at /welcome. The template ships a neutral sample so a
 * new app has a front door; replace its text with the app's own, or set LANDING to null to have
 * none: then every page except sign-in and set-password needs sign-in. When set, signed-out
 * visitors to / and people who sign out land there instead of on sign-in (links to other pages
 * still go to sign-in and back), and the sign-in page links back to it. The app's name (from the
 * server's APP_NAME) is shown above the headline. The page is public: write nothing that is not for
 * everyone who can reach the address. Fields:
 * - headline: the large hero line, e.g. what the app is for.
 * - text: one short paragraph under it.
 * - tiles: small tiles under the hero, shown on every screen size, in the SIGN_IN_TILES shape
 *   ({ title, text, icon }); [] for none. SIGN_IN_TILES itself may be reused.
 * - showWhatsNew: true to show the latest release's version, date and first few entries from the
 *   app's CHANGELOG.md (the same notes as What's new); nothing shows while it has no release.
 * To turn it off:
 *   export const LANDING: LandingConfig | null = null
 *
 * The app icon and favicon are not set here: they are the static files frontend/public/
 * brand-mark.svg, favicon.svg, favicon-32.png and apple-touch-icon.png; see the note in brand.css.
 */
import { LifebuoyIcon, ShieldCheckIcon, SparklesIcon } from '@heroicons/react/24/outline'

import type { AuthTile } from '@/platform/auth/AuthLayout.view'
import type { LandingConfig } from '@/platform/landing/landing'

export const SIGN_IN_TILES: readonly AuthTile[] = [
  { title: 'Secure by default', text: 'Sessions expire when unused and can be ended from any device.', icon: ShieldCheckIcon },
  { title: 'One place to work', text: 'The tools and records your team uses every day.', icon: SparklesIcon },
  { title: 'Help built in', text: 'Searchable help and release notes from the account menu.', icon: LifebuoyIcon },
]

export const LANDING: LandingConfig | null = {
  headline: 'Your team’s everyday work in one place',
  text: 'Sign in to pick up where you left off, keep track of what needs doing and find help when you need it.',
  tiles: SIGN_IN_TILES,
  showWhatsNew: true,
}
