import type { Page } from '@playwright/test'

import { ADMIN, BASE_URL } from './env'
import { expect, test, watchCsp } from './fixtures'
import { callApi, createUserViaApi, signIn, signInAsAdmin, signInFirstTime, signOut, uniqueName } from './helpers'

const TEMPORARY = 'Temporary-Pass-123'
const CHOSEN = 'Chosen-Pass-456789'
const TEAL = '#0f766e'

const accent = (page: Page) => page.evaluate(() => document.documentElement.style.getPropertyValue('--accent-action-light'))

async function expectPreferences(page: Page) {
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  await expect.poll(() => accent(page)).toBe(TEAL)
  // Top-bar layout: the navigation sits in the single top bar and there is no sidebar to collapse.
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Collapse sidebar' })).toHaveCount(0)
}

test('personal preferences follow the account across reloads and browsers', async ({ page, browser }) => {
  test.setTimeout(90_000)
  const username = uniqueName('e2e.prefs')
  const displayName = 'Preferences User'
  await signInAsAdmin(page)
  await createUserViaApi(page, username, displayName, TEMPORARY)
  await signOut(page)
  await signInFirstTime(page, username, displayName, TEMPORARY, CHOSEN)

  await page.getByRole('button', { name: 'Personalize' }).click()
  // The radios are drawn as tiles: click the tile (its label), as a user does.
  const choose = async (group: string, option: string) => {
    await page.getByRole('group', { name: group }).getByText(option, { exact: true }).click()
    await expect(page.getByRole('radio', { name: option })).toBeChecked()
  }
  await choose('Theme', 'Dark')
  await choose('Accent colour', 'Teal')
  await choose('Navigation', 'Top bar')
  await expect(page.getByText('Saving…')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expectPreferences(page)

  await page.reload()
  await expectPreferences(page)

  // A fresh browser has no local copy: the preferences come from the account.
  const context = await browser.newContext()
  const other = await context.newPage()
  const violations = await watchCsp(other)
  try {
    await signIn(other, username, CHOSEN)
    await expect(other.getByRole('button', { name: displayName, exact: true })).toBeVisible()
    await expectPreferences(other)
  } finally {
    expect(violations, 'Content Security Policy violations (second browser)').toEqual([])
    await context.close()
  }
})

test('Control Center keeps its frame fixed and falls back to page scrolling on small viewports', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await signInAsAdmin(page)
  await page.goto('/admin/users')
  const content = page.getByRole('main', { name: 'Administration content' })
  await expect(page.getByRole('heading', { name: 'User management' })).toBeVisible()
  await content.evaluate((element) => {
    const filler = document.createElement('div')
    filler.style.height = '1800px'
    element.appendChild(filler)
  })
  const header = page.getByRole('navigation', { name: 'Control Center sections' })
  const headerTop = (await header.boundingBox())?.y ?? 0
  await content.focus()
  await page.keyboard.press('PageDown')
  await expect.poll(() => content.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  expect(Math.abs(((await header.boundingBox())?.y ?? 0) - headerTop)).toBeLessThanOrEqual(1)

  const sidebar = page.getByRole('complementary')
  expect(await sidebar.evaluate((element) => getComputedStyle(element).position)).toBe('sticky')
  const box = await sidebar.boundingBox()
  expect(Math.abs((box?.y ?? 0) - 56)).toBeLessThanOrEqual(1)
  expect(Math.abs((box?.y ?? 0) + (box?.height ?? 0) - 720)).toBeLessThanOrEqual(1)
  await expect(sidebar.getByRole('link', { name: 'Control Center' })).toBeVisible()

  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 500 }]) {
    await page.setViewportSize(viewport)
    expect(await content.evaluate((element) => getComputedStyle(element).overflowY)).toBe('visible')
    await page.evaluate(() => window.scrollTo(0, 600))
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
    await page.evaluate(() => window.scrollTo(0, 0))
  }
})

test('System Health logs use only the main vertical content scroll', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await signInAsAdmin(page)
  await page.goto('/admin/system?tab=logs')
  const content = page.getByRole('main', { name: 'Administration content' })
  await expect(page.getByRole('table', { name: 'Server log lines, newest first' })).toBeVisible()
  await page.getByRole('button', { name: /^Show all fields of / }).first().click()
  await expect(page.getByRole('complementary', { name: 'Log details' })).toBeVisible()
  const nested = await content.evaluate((main) =>
    [...main.querySelectorAll<HTMLElement>('*')].filter((element) => {
      const overflow = getComputedStyle(element).overflowY
      return (overflow === 'auto' || overflow === 'scroll') && element.scrollHeight > element.clientHeight + 1
    }).map((element) => element.outerHTML.slice(0, 180)),
  )
  expect(nested).toEqual([])
})

test('Control Center preserves the top-bar navigation preference', async ({ page }) => {
  await signInAsAdmin(page)
  const original = (await (await page.request.get('/api/v1/auth/me')).json()).data.preferences
  try {
    await callApi(page, 'PUT', '/api/v1/auth/preferences', { ...original, layout: 'top' })
    await page.goto('/admin/system?tab=logs')
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' })).toBeVisible()
    await expect(page.getByRole('navigation', { name: 'Control Center sections' }).getByRole('link', { name: 'Logs' })).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('button', { name: 'Collapse sidebar' })).toHaveCount(0)
  } finally {
    await callApi(page, 'PUT', '/api/v1/auth/preferences', original)
  }
})

test('help search finds a topic and opens it with the words marked', async ({ page }) => {
  await signInAsAdmin(page)
  await page.getByRole('button', { name: 'admin', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Help' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible()

  await page.getByRole('searchbox', { name: 'Search help' }).fill('unlock')
  const result = page.getByRole('list', { name: 'Search help' }).getByRole('link', { name: /Managing users/ })
  await expect(result).toBeVisible()
  await expect(result.locator('mark').first()).toHaveText(/unlock/i)

  await page.getByRole('searchbox', { name: 'Search help' }).press('ArrowDown')
  await expect(page.getByRole('list', { name: 'Search help' }).getByRole('link').first()).toBeFocused()
  await result.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Managing users' })).toBeVisible()
  await expect(page.locator('article mark').first()).toBeVisible()
})

test('after signing in, only a page inside the app is returned to', async ({ page }) => {
  await page.goto('/admin/users')
  await expect(page).toHaveURL(/\/login$/)
  await signInWithCurrentState(page)
  await expect(page).toHaveURL(`${BASE_URL}/admin/users`)
  await signOut(page)

  // A crafted return address in the history entry, as a hostile link could arrange.
  await page.goto('/login')
  await page.evaluate(() => window.history.replaceState({ usr: { from: '//evil.example' }, key: 'e2e', idx: 0 }, '', '/login'))
  await page.reload()
  await signInWithCurrentState(page)
  await expect(page).toHaveURL(`${BASE_URL}/`)
  await expect(page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening), admin$/ })).toBeVisible()
})

/** Sign in on the current /login page, keeping its history state (signIn() would navigate). */
async function signInWithCurrentState(page: Page) {
  await page.getByLabel('Username').fill(ADMIN.username)
  await page.getByLabel('Password', { exact: true }).fill(ADMIN.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}
