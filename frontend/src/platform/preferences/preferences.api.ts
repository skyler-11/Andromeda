import { api, unwrap } from '@/platform/api/client'
import type { components } from '@/platform/api/schema.gen'
import type { CurrentUser } from '@/platform/auth/auth.api'
import { DEFAULT_THEME_MODE } from '@/platform/ui/theme/theme'

export type Preferences = components['schemas']['UserPreferences']
export type LayoutMode = Preferences['layout']
export type DensityMode = Preferences['density']

export const DEFAULT_PREFERENCES: Preferences = { theme: DEFAULT_THEME_MODE, accent: null, customAccent: null, layout: 'sidebar', density: 'comfortable' }

/** Replaces the signed-in user's preferences; resolves to the updated user. */
export function savePreferences(preferences: Preferences): Promise<CurrentUser> {
  return unwrap(api.PUT('/api/v1/auth/preferences', { body: preferences }))
}
