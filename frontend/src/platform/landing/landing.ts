import type { AuthTile } from '@/platform/auth/AuthLayout.view'

/**
 * An app's optional public landing page (`/welcome`), set in `src/app/brand.ts` as `LANDING`.
 * The template ships a neutral sample; `null` turns it off, and then every page but sign-in and
 * set-password needs sign-in.
 */
export type LandingConfig = {
  /** The large hero line, e.g. what the app is for. */
  headline: string
  /** One short paragraph under the headline. */
  text: string
  /** Small tiles under the hero: a title, one line of text and an icon (the sign-in tile shape). */
  tiles: readonly AuthTile[]
  /** Show the latest release's version, date and a few highlights from the bundled changelog. */
  showWhatsNew: boolean
}

/** The landing page's address. Registered only when an app sets `LANDING`. */
export const LANDING_PATH = '/welcome'
