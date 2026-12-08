export type ErrorPageText = { code: string; title: string; message: string }

export const ERROR_PAGES = {
  notFound: { code: '404', title: 'Page not found', message: 'The page you requested does not exist.' },
  forbidden: { code: '403', title: 'Access denied', message: 'You do not have permission to view this page.' },
  serverError: {
    code: '500',
    title: 'Something went wrong',
    message: 'This page could not be displayed. Try again, or go back to the home page.',
  },
  unavailable: {
    code: '503',
    title: 'Service unavailable',
    message: 'The service is temporarily unavailable. Try again in a few minutes.',
  },
  sessionExpired: {
    code: '401',
    title: 'Your session has expired',
    message: 'For your security you were signed out. Sign in again to continue.',
  },
} as const satisfies Record<string, ErrorPageText>

export const ERROR_ACTIONS = {
  home: 'Go to the home page',
  retry: 'Try again',
  signIn: 'Sign in again',
} as const
