/*
 * This app's brand content, next to brand.css (its colours). Edit these when re-branding.
 *
 * SIGN_IN_TILES: up to three small tiles under the sign-in card on wide screens (hidden on
 * narrow ones). Each has a title, one line of text and an icon from @heroicons/react/24/outline.
 * Use [] to show none. Keep the text short and true for every user who can reach the page.
 */
import { LifebuoyIcon, ShieldCheckIcon, SparklesIcon } from '@heroicons/react/24/outline'

import type { AuthTile } from '@/platform/auth/AuthLayout.view'

export const SIGN_IN_TILES: readonly AuthTile[] = [
  { title: 'Secure by default', text: 'Sessions expire when unused and can be ended from any device.', icon: ShieldCheckIcon },
  { title: 'One place to work', text: 'The tools and records your team uses every day.', icon: SparklesIcon },
  { title: 'Help built in', text: 'Searchable help and release notes from the account menu.', icon: LifebuoyIcon },
]
