import type { Page } from '@playwright/test'

import { ADMIN, BASE_URL } from './env'
import { expect, test, watchCsp } from './fixtures'
import { createUserViaApi, signIn, signInAsAdmin, signInFirstTime, signOut, uniqueName } from './helpers'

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

test('the sidebar fills the window height on long pages, with its footer at the bottom', async ({ page }) => {
  await signInAsAdmin(page)
  // The Logs tab lists up to 200 lines: far taller than the window.
  await page.goto('/admin/system?tab=logs&requestId=')
  await expect(page.getByRole('table', { name: 'Server log lines, newest first' })).toBeVisible()
  await page.mouse.wheel(0, 20_000)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(300)

  const viewport = page.viewportSize()
  const sidebar = page.getByRole('complementary')
  expect(await sidebar.evaluate((element) => getComputedStyle(element).position)).toBe('sticky')
  const box = await sidebar.boundingBox()
  const height = viewport?.height ?? 0
  // Within a pixel: layout may land on half pixels.
  expect(Math.abs((box?.y ?? 0) - 56)).toBeLessThanOrEqual(1)
  expect(Math.abs((box?.y ?? 0) + (box?.height ?? 0) - height)).toBeLessThanOrEqual(1)
  const footer = await sidebar.getByText(/^Version /).boundingBox()
  expect((footer?.y ?? 0) + (footer?.height ?? 0)).toBeLessThanOrEqual(height)
  expect(footer?.y ?? 0).toBeGreaterThan(height - 56)
  // The column behind it (surface and hairline) runs to the bottom of the page, not of the window.
  const column = await sidebar.evaluate((element) => {
    const rect = element.parentElement?.getBoundingClientRect()
    return { bottom: (rect?.bottom ?? 0) + window.scrollY, page: document.documentElement.scrollHeight }
  })
  expect(Math.abs(column.bottom - column.page)).toBeLessThanOrEqual(1)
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
