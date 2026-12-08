export const MAINTENANCE_TEXT = {
  pageTitle: 'Down for maintenance',
  defaultMessage: 'The application is being maintained. Please try again later.',
  since: (time: string) => `Since ${time}`,
  autoCheck: 'This page checks every 30 seconds and returns to the app as soon as maintenance ends.',
  checkNow: 'Check again',
  signOut: 'Sign out',
  banner: 'Maintenance mode is on: only administrators can use the app',
  bannerLink: 'Open System Health',
  signInNotice: 'Maintenance in progress. Only administrators can sign in.',
} as const

/** The error code of the server's 503 while maintenance is on. */
export const MAINTENANCE_CODE = 'MAINTENANCE'
