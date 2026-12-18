import type { Browser, Page } from '@playwright/test'

import { expect, test, watchCsp } from './fixtures'
import { createUserViaApi, expectSignedOutHome, openAdmin, signIn, signInAsAdmin, signInFirstTime, signOut, uniqueName } from './helpers'

const TEMPORARY = 'Temporary-Pass-123'
const CHOSEN = 'Chosen-Pass-456789'

/** A page in its own browser context (its own cookies), with the CSP guard attached. */
async function separatePage(browser: Browser) {
  const context = await browser.newContext()
  const page = await context.newPage()
  const violations = await watchCsp(page)
  return { context, page, violations }
}

async function setMaintenance(page: Page, enabled: boolean) {
  const toggle = page.getByRole('switch', { name: 'Maintenance mode' })
  if ((await toggle.isChecked()) === enabled) return
  await toggle.click()
  if (enabled) await page.getByRole('alertdialog').getByRole('button', { name: 'Turn on' }).click()
  await expect(toggle).toBeChecked({ checked: enabled })
}

test('maintenance mode sends users to the maintenance page until it is turned off', async ({ page, browser }) => {
  test.setTimeout(90_000)
  const username = uniqueName('e2e.maint')
  const displayName = 'Maintenance User'
  const user = await separatePage(browser)

  try {
    await signInAsAdmin(page)
    await createUserViaApi(page, username, displayName, TEMPORARY)
    await signInFirstTime(user.page, username, displayName, TEMPORARY, CHOSEN)

    await openAdmin(page, 'System health')
    await expect(page.getByRole('heading', { name: 'Overview', level: 1 })).toBeVisible()
    await openAdmin(page, 'Maintenance')
    await page.getByLabel('Message for users').fill('E2E maintenance window')
    await setMaintenance(page, true)
    await expect(page.getByText('Maintenance mode is on: only administrators can use the app')).toBeVisible()

    // The user's next request is refused with 503 MAINTENANCE; a reload reads /meta.
    await user.page.reload()
    await expect(user.page.getByRole('heading', { name: 'Down for maintenance' })).toBeVisible()
    await expect(user.page.getByText('E2E maintenance window')).toBeVisible()

    await setMaintenance(page, false)
    await expect(page.getByText('Maintenance mode is on: only administrators can use the app')).toHaveCount(0)

    await user.page.getByRole('button', { name: 'Check again' }).click()
    await expect(user.page.getByRole('heading', { name: 'Down for maintenance' })).toHaveCount(0)
    await expect(user.page.getByRole('button', { name: displayName, exact: true })).toBeVisible()
  } finally {
    // The suite shares one database: never leave maintenance on for the specs that follow.
    if (page.url().includes('/admin/system')) await setMaintenance(page, false).catch(() => undefined)
    expect(user.violations, 'Content Security Policy violations (user)').toEqual([])
    await user.context.close()
  }
})

test('a user signs out their other session from Signed-in devices', async ({ page, browser }) => {
  test.setTimeout(90_000)
  const username = uniqueName('e2e.devices')
  const displayName = 'Devices User'
  const other = await separatePage(browser)

  try {
    await signInAsAdmin(page)
    await createUserViaApi(page, username, displayName, TEMPORARY)
    await signOut(page)
    await signInFirstTime(page, username, displayName, TEMPORARY, CHOSEN)
    await signIn(other.page, username, CHOSEN)
    await expect(other.page.getByRole('button', { name: displayName, exact: true })).toBeVisible()

    await page.getByRole('button', { name: displayName, exact: true }).click()
    await page.getByRole('menuitem', { name: 'Signed-in devices' }).click()
    await expect(page.getByRole('heading', { name: 'Signed-in devices' })).toBeVisible()
    const sessions = page.getByRole('list', { name: 'Active sessions' }).getByRole('listitem')
    await expect(sessions).toHaveCount(2)
    await expect(sessions.filter({ hasText: 'This device' })).toHaveCount(1)

    await page.getByRole('button', { name: 'Sign out everywhere else' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: 'Sign out everywhere else' }).click()
    await expect(sessions).toHaveCount(1)
    await expect(sessions.first()).toContainText('This device')

    // Its session is gone: reloading Home lands on the signed-out front door.
    await other.page.reload()
    await expectSignedOutHome(other.page)
    await expect(page).toHaveURL(/\/account\/sessions$/)
  } finally {
    expect(other.violations, 'Content Security Policy violations (other context)').toEqual([])
    await other.context.close()
  }
})