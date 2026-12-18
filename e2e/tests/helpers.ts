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
  await expect(navLink(page, 'Control Center')).toBeVisible()
}

export async function openAdmin(page: Page, name: string) {
  const sections = page.getByRole('navigation', { name: 'Control Center sections' })
  if (!(await sections.isVisible())) await navLink(page, 'Control Center').click()
  if (name === 'System health') {
    const system = sections.getByRole('button', { name: 'System health', exact: true })
    if (await system.getAttribute('aria-expanded') === 'false') await system.click()
    await sections.getByRole('link', { name: 'System health overview', exact: true }).click()
  } else {
    await sections.getByRole('link', { name, exact: true }).click()
  }
}

/**
 * Where a signed-out visit to `/` and a deliberate sign-out land: the landing page (on by default,
 * `LANDING` in frontend/src/app/brand.ts), whose "Sign in" is a link to the form.
 */
export async function expectSignedOutHome(page: Page) {
  await expect(page).toHaveURL(/\/welcome$/)
  await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible()
}

/** The CLI-created administrator's display name is its username. */
export async function signOut(page: Page, displayName = ADMIN.username) {
  await page.getByRole('button', { name: displayName, exact: true }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expectSignedOutHome(page)
}

/** Unique per run, so tests never depend on data left by an earlier test. */
export function uniqueName(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}`
}

/**
 * Create a USER through the API with the signed-in administrator's session in `page`, so a spec
 * that is not about the Users screen does not depend on it.
 */
export async function createUserViaApi(page: Page, username: string, displayName: string, temporaryPassword: string) {
  const meta = (await (await page.request.get('/api/v1/meta')).json()).data
  const cookies = await page.context().cookies()
  const csrf = cookies.find((cookie) => cookie.name === meta.auth.csrfCookie)?.value ?? ''
  const response = await page.request.post('/api/v1/admin/users', {
    headers: { [meta.auth.csrfHeader]: csrf },
    data: { username, displayName, temporaryPassword, role: 'USER' },
  })
  expect(response.status(), await response.text()).toBe(201)
}

/** A JSON call with the signed-in session's CSRF token, as the app makes it; resolves to `data`. */
export async function callApi(page: Page, method: 'POST' | 'PUT', path: string, data: unknown) {
  const meta = (await (await page.request.get('/api/v1/meta')).json()).data
  const csrf = (await page.context().cookies()).find((cookie) => cookie.name === meta.auth.csrfCookie)?.value ?? ''
  const response = await page.request.fetch(path, { method, headers: { [meta.auth.csrfHeader]: csrf }, data })
  expect(response.ok(), await response.text()).toBe(true)
  return (await response.json()).data
}

/** First sign-in of a user created with a temporary password: replace it and reach the app. */
export async function signInFirstTime(page: Page, username: string, displayName: string, temporary: string, chosen: string) {
  await signIn(page, username, temporary)
  await expect(page.getByRole('heading', { name: 'Change password' })).toBeVisible()
  await page.getByLabel('Current password').fill(temporary)
  await page.getByLabel('New password', { exact: true }).fill(chosen)
  await page.getByLabel('Repeat new password').fill(chosen)
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByRole('button', { name: displayName, exact: true })).toBeVisible()
}