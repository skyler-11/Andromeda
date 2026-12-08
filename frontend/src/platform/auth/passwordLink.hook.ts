import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { errorCode } from './form'
import { completePasswordLink, inspectPasswordLink, type PasswordLinkAccount } from './auth.api'
import { PASSWORD_LINK_ERROR_CODES } from './auth.messages'

export type PasswordLinkState =
  | { status: 'checking' }
  | { status: 'invalid' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; account: PasswordLinkAccount }
  | { status: 'done'; message: string }

/** The token from a `#token=...` fragment; links carry it there so it never reaches a server log. */
export function tokenFromHash(hash: string): string | undefined {
  return new URLSearchParams(hash.replace(/^#/, '')).get('token')?.trim() || undefined
}

const isInvalid = (error: unknown) => errorCode(error) === PASSWORD_LINK_ERROR_CODES.invalid

// A truncated or mangled link (e.g. wrapped by a mail client) fails the token's format check with
// a validation error before the server looks it up: for the user it is just as unusable.
const isUnusable = (error: unknown) => isInvalid(error) || errorCode(error) === PASSWORD_LINK_ERROR_CODES.malformed

/**
 * Reads the link token once, keeps it in memory only and removes the fragment from the address bar
 * and history entry, then checks the link and lets the user set a password with it.
 */
export function usePasswordLink() {
  const location = useLocation()
  const navigate = useNavigate()
  const [token, setToken] = useState(() => tokenFromHash(location.hash))
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<PasswordLinkState>(() => (token ? { status: 'checking' } : { status: 'invalid' }))

  // A link opened in a tab already showing this page changes only the fragment (no page load):
  // adopt its token, as React's recommended state adjustment during render.
  const hashToken = tokenFromHash(location.hash)
  if (hashToken && hashToken !== token) {
    setToken(hashToken)
    setState({ status: 'checking' })
  }

  useEffect(() => {
    // `replace` swaps the current history entry, so Back, bookmarks and history keep no token.
    if (location.hash) void navigate({ pathname: location.pathname, search: location.search }, { replace: true })
  }, [location.hash, location.pathname, location.search, navigate])

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    inspectPasswordLink(token, controller.signal)
      .then((account) => setState({ status: 'ready', account }))
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setState(isUnusable(error) ? { status: 'invalid' } : { status: 'error', error })
      })
    return () => controller.abort()
  }, [token, revision])

  const retry = useCallback(() => {
    setState({ status: 'checking' })
    setRevision((current) => current + 1)
  }, [])

  /** Throws for the form to show (e.g. the password policy); a spent or expired link ends the flow. */
  const complete = useCallback(
    async (newPassword: string) => {
      if (!token) return
      try {
        setState({ status: 'done', message: await completePasswordLink(token, newPassword) })
      } catch (error) {
        if (isInvalid(error)) setState({ status: 'invalid' })
        else throw error
      }
    },
    [token],
  )

  return { state, retry, complete }
}
