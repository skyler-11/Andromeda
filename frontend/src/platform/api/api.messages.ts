export const API_TEXT = {
  generic: 'Something went wrong. Try again.',
  rateLimited: (seconds: number) => `Too many requests. Try again in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`,
} as const
