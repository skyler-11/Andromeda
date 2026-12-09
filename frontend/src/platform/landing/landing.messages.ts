export const LANDING_TEXT = {
  /** The browser tab's title. */
  pageTitle: 'Welcome',
  signIn: 'Sign in',
  signInHint: 'Use the account your administrator gave you.',
  tilesLabel: 'About this app',
  whatsNewHeading: "What's new",
  version: (version: string) => `Version ${version}`,
  released: 'Released',
  highlightsLabel: 'Highlights of the latest release',
} as const

/** How many changelog entries the landing page shows from the latest release. */
export const LANDING_HIGHLIGHTS = 4
