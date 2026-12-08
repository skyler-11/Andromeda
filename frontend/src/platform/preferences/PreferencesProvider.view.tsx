import type { ReactNode } from 'react'

import { PreferencesContext, usePreferencesState } from './preferences.hook'

/** Inside AuthProvider and UiProvider: follows the signed-in account's saved preferences. */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const preferences = usePreferencesState()
  return <PreferencesContext value={preferences}>{children}</PreferencesContext>
}
