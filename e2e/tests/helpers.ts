import { expect, type Page } from '@playwright/test'

import { ADMIN } from './env'

export async function signIn(page: Page, username = ADMIN.username, password = ADMIN.password) {
  await page.goto('/login')
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

/**
 * A sidebar entry. Scoped to the navigation because the home page's quick-link and stat cards
 * repeat these names (Playwright matches names by substring).
 */
export function navLink(page: Page, name: string) {
  return page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true })
}

export async function signInAsAdmin(page: Page) {
  await signIn(page)
  await expect(navLink(page, 'Users')).toBeVisible()
}

/** The CLI-created administrator's display name is its username. */
export async function signOut(page: Page, displayName = ADMIN.username) {
  await page.getByRole('button', { name: displayName, exact: true }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
}

/** Unique per run, so tests never depend on data left by an earlier test. */
export function uniqueName(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}`
}
