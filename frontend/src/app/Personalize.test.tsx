import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'

import { DENSITY_STORAGE_KEY } from '@/platform/ui/theme/density'
import { ACCENT_STORAGE_KEY } from '@/platform/ui/theme/theme'
import { findSignedOutHome } from '@/test/account'
import { envelope, errorResponse, HOME_HEADING, metaEnvelope, stubApi, testUser } from '@/test/api'

import { App } from './App'

type Preferences = { theme: string; accent: string | null; customAccent: string | null; layout: string; density: string }
const DEFAULTS: Preferences = { theme: 'system', accent: null, customAccent: null, layout: 'sidebar', density: 'comfortable' }
const PREFERENCES = '/api/v1/auth/preferences'

const root = document.documentElement
const accentAction = () => root.style.getPropertyValue('--accent-action-light')

function openApp(saved: Partial<Preferences> = {}, save?: (body: Preferences) => ReturnType<typeof envelope> | Promise<ReturnType<typeof envelope>> | ReturnType<typeof errorResponse>) {
  const bodies: Preferences[] = []
  let current: Preferences = { ...DEFAULTS, ...saved }
  window.history.pushState({}, '', '/')
  stubApi({
    '/api/v1/meta': { body: metaEnvelope() },
    '/api/v1/auth/me': () => envelope(testUser({ role: 'ADMIN', preferences: current })),
    '/api/v1/dashboard': envelope({ cards: [] }),
    '/api/v1/auth/logout': envelope(null, 'Signed out'),
    [PREFERENCES]: async (request) => {
      const body = (await request.json()) as Preferences
      bodies.push(body)
      if (save) return save(body)
      current = body
      return envelope(testUser({ role: 'ADMIN', preferences: body }))
    },
  })
  render(<App />)
  return { bodies }
}

async function openPersonalize() {
  await screen.findByRole('heading', { name: HOME_HEADING })
  await userEvent.click(screen.getByRole('button', { name: 'Personalize' }))
  // OptionTiles: native radios in a fieldset named by its legend.
  return screen.findByRole('group', { name: 'Theme' })
}

afterEach(() => {
  document.cookie = 'test_csrf=; Max-Age=0; Path=/'
})

describe('personal preferences', () => {
  it('applies the theme and accent saved on the account', async () => {
    openApp({ theme: 'dark', accent: 'rose' })
    await screen.findByRole('heading', { name: HOME_HEADING })
    await waitFor(() => expect(root).toHaveClass('dark'))
    expect(accentAction()).toBe('#e11d48')
    expect(JSON.parse(window.localStorage.getItem(ACCENT_STORAGE_KEY) ?? '{}')).toEqual({ accent: 'rose', customAccent: null })
  })

  it('uses the brand colours for an accent name it does not know', async () => {
    openApp({ accent: 'neon-glow' })
    await screen.findByRole('heading', { name: HOME_HEADING })
    expect(accentAction()).toBe('')
  })

  it('applies a palette at once and saves the whole preference set', async () => {
    let finish = () => undefined as void
    const { bodies } = openApp({}, (body) => new Promise((resolve) => (finish = () => resolve(envelope(testUser({ role: 'ADMIN', preferences: body }))))))
    await openPersonalize()

    await userEvent.click(screen.getByRole('radio', { name: 'Forest' }))
    // Optimistic: applied before the server answers.
    expect(accentAction()).toBe('#2f7d32')
    expect(screen.getByRole('radio', { name: 'Forest' })).toBeChecked()
    expect(screen.getByText('Saving…')).toBeInTheDocument()
    await waitFor(() => expect(bodies).toEqual([{ ...DEFAULTS, accent: 'forest' }]))
    await act(async () => finish())
    await waitFor(() => expect(screen.queryByText('Saving…')).not.toBeInTheDocument())
    expect(accentAction()).toBe('#2f7d32')
  })

  it('rolls back and says so when saving fails', async () => {
    openApp({ accent: 'ocean' }, () => errorResponse(500, 'INTERNAL_ERROR', 'Server error'))
    await openPersonalize()
    expect(accentAction()).toBe('#2563eb')

    await userEvent.click(screen.getByRole('radio', { name: 'Amber' }))
    expect(await screen.findByText(/Your preferences were not saved/)).toBeInTheDocument()
    expect(accentAction()).toBe('#2563eb')
    expect(screen.getByRole('radio', { name: 'Ocean' })).toBeChecked()
  })

  it('switches the theme for this account', async () => {
    const { bodies } = openApp({ theme: 'dark' })
    await openPersonalize()
    await waitFor(() => expect(root).toHaveClass('dark'))

    await userEvent.click(screen.getByRole('radio', { name: 'Light' }))
    expect(root).not.toHaveClass('dark')
    await waitFor(() => expect(bodies.at(-1)).toEqual({ ...DEFAULTS, theme: 'light' }))
  })

  it('takes a custom colour, saves it once typing settles and explains any adjustment', async () => {
    const { bodies } = openApp()
    await openPersonalize()
    await userEvent.click(screen.getByRole('radio', { name: 'Custom' }))
    const hex = await screen.findByRole('textbox', { name: 'Custom colour' })

    await userEvent.clear(hex)
    await userEvent.type(hex, '#ffe0')
    expect(hex).toHaveAccessibleDescription(/Enter a colour as # followed by six hex digits/)
    await userEvent.type(hex, '00')
    await waitFor(() => expect(bodies.at(-1)).toEqual({ ...DEFAULTS, accent: 'custom', customAccent: '#ffe000' }))
    // Pale yellow fails 3:1 on white: the light theme uses a darker shade and says so.
    expect(await screen.findByText('Adjusted for readability')).toBeInTheDocument()
    expect(accentAction()).not.toBe('#ffe000')
    expect(bodies.filter((body) => body.customAccent === '#ffe000')).toHaveLength(1)
  })

  it('shows the navigation as a top bar when chosen', async () => {
    openApp({ layout: 'top' })
    await screen.findByRole('heading', { name: HOME_HEADING })
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('button', { name: 'Collapse sidebar' })).not.toBeInTheDocument()

    await userEvent.click(within(nav).getByRole('button', { name: 'Administration' }))
    const menu = await screen.findByRole('menu')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Control Center' }))
    const sections = await screen.findByRole('navigation', { name: 'Control Center sections' })
    await userEvent.click(within(sections).getByRole('link', { name: 'Users' }))
    expect(await screen.findByRole('heading', { name: 'User management' })).toBeInTheDocument()
  })

  it('forgets the accent and density on sign-out, so the signed-out pages show the defaults', async () => {
    openApp({ accent: 'violet', density: 'compact' })
    await screen.findByRole('heading', { name: HOME_HEADING })
    expect(accentAction()).toBe('#7c3aed')
    expect(root).toHaveAttribute('data-density', 'compact')

    await userEvent.click(screen.getByRole('button', { name: 'Alice Doe' }))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }))
    await findSignedOutHome()
    expect(accentAction()).toBe('')
    expect(window.localStorage.getItem(ACCENT_STORAGE_KEY)).toBeNull()
    expect(root).toHaveAttribute('data-density', 'comfortable')
    expect(window.localStorage.getItem(DENSITY_STORAGE_KEY)).toBeNull()
  })
})

describe('density', () => {
  it('applies the density saved on the account and keeps a local copy for the next first paint', async () => {
    openApp({ density: 'compact' })
    await screen.findByRole('heading', { name: HOME_HEADING })
    expect(root).toHaveAttribute('data-density', 'compact')
    expect(window.localStorage.getItem(DENSITY_STORAGE_KEY)).toBe('compact')
  })

  it('switches between Comfortable and Compact at once and saves the choice', async () => {
    const { bodies } = openApp()
    await openPersonalize()
    const group = screen.getByRole('group', { name: 'Density' })
    expect(within(group).getByRole('radio', { name: 'Comfortable' })).toBeChecked()
    expect(root).toHaveAttribute('data-density', 'comfortable')

    await userEvent.click(within(group).getByRole('radio', { name: 'Compact' }))
    // Optimistic: the rows tighten before the server answers.
    expect(root).toHaveAttribute('data-density', 'compact')
    await waitFor(() => expect(bodies.at(-1)).toEqual({ ...DEFAULTS, density: 'compact' }))
    await waitFor(() => expect(window.localStorage.getItem(DENSITY_STORAGE_KEY)).toBe('compact'))

    await userEvent.click(within(group).getByRole('radio', { name: 'Comfortable' }))
    expect(root).toHaveAttribute('data-density', 'comfortable')
    await waitFor(() => expect(bodies.at(-1)).toEqual(DEFAULTS))
  })

  it('rolls the density back when saving fails', async () => {
    openApp({}, () => errorResponse(500, 'INTERNAL_ERROR', 'Server error'))
    await openPersonalize()
    await userEvent.click(screen.getByRole('radio', { name: 'Compact' }))
    expect(await screen.findByText(/Your preferences were not saved/)).toBeInTheDocument()
    expect(root).toHaveAttribute('data-density', 'comfortable')
    expect(screen.getByRole('radio', { name: 'Comfortable' })).toBeChecked()
  })
})
