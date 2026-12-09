import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { ClockIcon, InboxIcon } from '@heroicons/react/24/outline'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import type { LandingConfig } from '@/platform/landing/landing'
import { signOutFromAccountMenu } from '@/test/account'
import { envelope, errorResponse, HOME_HEADING, metaEnvelope, SIGN_IN_HEADING, stubApi, testUser } from '@/test/api'

import { App } from './App'
import { LANDING as BRAND_LANDING } from './brand'

// The template's own changelog has no releases; the landing page reads the made-up history.
vi.mock('virtual:app-changelog', () => ({
  default: readFileSync(resolve('src/test/fixtures/CHANGELOG.fixture.md'), 'utf8'),
}))

const TILES: LandingConfig['tiles'] = [
  { title: 'Raise a request', text: 'Say what you need and why.', icon: InboxIcon },
  { title: 'Follow it', text: 'See where every request stands.', icon: ClockIcon },
]
const LANDING: LandingConfig = {
  headline: 'Requests and approvals in one place',
  text: 'Raise a request, follow its progress and approve your team\u2019s work.',
  tiles: TILES,
  showWhatsNew: false,
}
const WITH_NOTES: LandingConfig = { ...LANDING, showWhatsNew: true }

// The landing page is a lazy chunk; its first, cold import can outlast the default wait under load.
const landingHeading = () =>
  screen.findByRole('heading', { level: 1, name: LANDING.headline }, { timeout: 10000 })

/** Signed out until /auth/login succeeds; signed in from the start with `signedIn`. */
function stubSession({ signedIn = false } = {}) {
  let session = signedIn
  return stubApi({
    '/api/v1/meta': { body: metaEnvelope() },
    '/api/v1/auth/me': () => (session ? envelope(testUser()) : errorResponse(401, 'NOT_AUTHENTICATED')),
    '/api/v1/auth/login': () => {
      session = true
      return envelope(testUser())
    },
    '/api/v1/auth/logout': () => {
      session = false
      return envelope(null)
    },
    '/api/v1/dashboard': envelope({ cards: [] }),
  })
}

function open(path: string, landing: LandingConfig | null, session: { signedIn?: boolean } = {}) {
  window.history.pushState({}, '', path)
  const fetchMock = stubSession(session)
  render(<App landing={landing} />)
  return fetchMock
}

async function signIn() {
  await userEvent.type(await screen.findByLabelText('Username'), 'alice')
  await userEvent.type(screen.getByLabelText('Password'), 'a long password')
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('without a landing page (LANDING = null)', { timeout: 20000 }, () => {
  it('sends a signed-out visit to / to sign-in, with no link to a landing page', async () => {
    open('/', null)
    expect(await screen.findByRole('heading', { name: SIGN_IN_HEADING })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
    expect(screen.queryByRole('link', { name: 'About Test App' })).not.toBeInTheDocument()
  })

  it('does not register /welcome: signed out it is a page behind sign-in, signed in it is not found', async () => {
    open('/welcome', null)
    expect(await screen.findByRole('heading', { name: SIGN_IN_HEADING })).toBeInTheDocument()
    expect(window.history.state?.usr).toMatchObject({ from: '/welcome' })
    expect(screen.queryByRole('heading', { name: LANDING.headline })).not.toBeInTheDocument()
  })

  it('shows the not-found page at /welcome when signed in', async () => {
    open('/welcome', null, { signedIn: true })
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })
})

describe('the template default', { timeout: 20000 }, () => {
  it('ships with the sample landing page on, with the latest release notes', async () => {
    expect(BRAND_LANDING).not.toBeNull()
    window.history.pushState({}, '', '/')
    stubSession()
    render(<App />)
    expect(
      await screen.findByRole('heading', { level: 1, name: BRAND_LANDING?.headline }, { timeout: 10000 }),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/welcome')
    expect(await screen.findByRole('list', { name: 'Highlights of the latest release' })).toBeInTheDocument()
  })
})

describe('with a landing page', { timeout: 20000 }, () => {
  it('welcomes a signed-out visit to / with the app, the headline, the tiles and a Sign in button', async () => {
    const fetchMock = open('/', LANDING)
    expect(await landingHeading()).toBeInTheDocument()
    expect(window.location.pathname).toBe('/welcome')
    expect(screen.getByText(LANDING.text)).toBeInTheDocument()
    expect(screen.getAllByText('Test App').length).toBeGreaterThan(0)
    const tiles = screen.getByRole('list', { name: 'About this app' })
    expect(within(tiles).getAllByRole('listitem')).toHaveLength(TILES.length)
    // Release notes only when the app asks for them.
    expect(screen.queryByRole('heading', { name: 'Version 1.3.0' })).not.toBeInTheDocument()
    // Public: nothing but the bootstrap metadata and the session probe.
    const paths = fetchMock.mock.calls.map(([request]) => new URL(request.url).pathname)
    expect(new Set(paths)).toEqual(new Set(['/api/v1/meta', '/api/v1/auth/me']))

    await userEvent.click(screen.getByRole('link', { name: 'Sign in' }))
    expect(await screen.findByRole('heading', { name: SIGN_IN_HEADING })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/login')
    // A small way back from sign-in.
    await userEvent.click(screen.getByRole('link', { name: 'About Test App' }))
    expect(await landingHeading()).toBeInTheDocument()
  })

  it('still sends a deep link to sign-in and back to the page afterwards', async () => {
    open('/account/password', LANDING)
    expect(await screen.findByRole('heading', { name: SIGN_IN_HEADING })).toBeInTheDocument()
    expect(window.history.state?.usr).toMatchObject({ from: '/account/password' })
    await signIn()
    await waitFor(() => expect(window.location.pathname).toBe('/account/password'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Change password' })).toBeInTheDocument()
  })

  it('lands on the landing page after a deliberate sign-out', async () => {
    open('/', LANDING, { signedIn: true })
    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()
    await signOutFromAccountMenu()
    expect(await landingHeading()).toBeInTheDocument()
    expect(window.location.pathname).toBe('/welcome')
  })

  it('sends a signed-in visitor to Home', async () => {
    open('/welcome', LANDING, { signedIn: true })
    expect(await screen.findByRole('heading', { name: HOME_HEADING })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
  })

  it("shows the latest release's version, date and highlights when chosen, never the unreleased notes", async () => {
    open('/welcome', WITH_NOTES)
    const notes = (
      await screen.findByRole('heading', { level: 2, name: 'Version 1.3.0' }, { timeout: 10000 })
    ).closest('section') as HTMLElement
    expect(within(notes).getByText(/^Released/).querySelector('time')).toHaveAttribute('dateTime', '2027-02-14')
    const highlights = within(notes).getByRole('list', { name: 'Highlights of the latest release' })
    expect(within(highlights).getAllByRole('listitem')).toHaveLength(4)
    expect(highlights).toHaveTextContent('Bulk approval')
    expect(highlights).toHaveTextContent('Security')
    expect(screen.queryByText('Saved filters on the requests list.')).not.toBeInTheDocument()
  })
})
