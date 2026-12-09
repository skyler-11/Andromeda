import { api } from './client'

/**
 * Make sure the access cookie is fresh before the browser itself requests a same-origin URL
 * (a download link or an EventSource). Those requests bypass the API client, so they cannot
 * refresh an expired access token; one cheap call through the client does it first. Never throws:
 * if the session has really ended, the client has already signed the user out.
 */
export async function primeSession(): Promise<void> {
  try {
    await api.GET('/api/v1/auth/me')
  } catch {
    // The download or stream reports its own failure.
  }
}

/**
 * Download a file served with `Content-Disposition: attachment` through a plain anchor, so the
 * session cookie is sent and nothing is held in memory. Same origin only: the CSP's
 * `connect-src 'self'` is not involved, because a download is a navigation, not a fetch.
 */
export async function downloadFile(url: string): Promise<void> {
  await primeSession()
  const anchor = document.createElement('a')
  anchor.href = url
  // The server names the file; an empty `download` keeps that name and stays on the page.
  anchor.download = ''
  anchor.rel = 'noopener'
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
}
