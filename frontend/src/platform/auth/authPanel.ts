import { createContext } from 'react'

/** The app's words on the brand panel of sign-in and the pages around it (`src/app/brand.ts`). */
export type AuthPanelConfig = {
  /** One short line under the app's name, e.g. what the app is for. */
  tagline?: string
  /** A small line at the foot of the panel on wide screens. */
  footer?: string
}

/** Provided once by the app; without it the panel shows only the icon and the app's name. */
export const AuthPanelContext = createContext<AuthPanelConfig>({})
