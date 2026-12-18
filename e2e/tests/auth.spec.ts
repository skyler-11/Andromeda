import { expect, test } from './fixtures'

import { ADMIN } from './env'
import { expectSignedOutHome, navLink, signIn, signInAsAdmin, signOut } from './helpers'

test('a wrong password is refused without revealing which part was wrong', async ({ page }) => {
  await signIn(page, ADMIN.username, 'not-the-password')

  await expect(page.getByText('The username or password is incorrect')).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
})

test('an administrator signs in, survives a reload and signs out', async ({ page }) => {
  await signInAsAdmin(page)

  await page.reload()
  await expect(navLink(page, 'Control Center')).toBeVisible()

  await signOut(page)
  await page.goto('/admin/users')
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
})

test('unknown pages show the not-found page inside the app', async ({ page }) => {
  await signInAsAdmin(page)

  await page.goto('/no/such/page')

  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await expect(navLink(page, 'Control Center')).toBeVisible()
})

test('the landing page (on by default) is the signed-out front door; deep links still go to sign-in', async ({ page }) => {
  await page.goto('/')
  await expectSignedOutHome(page)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()

  await page.getByRole('link', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  // With a landing page, sign-in offers the way back to it.
  await expect(page.getByRole('link', { name: /^About / })).toBeVisible()

  await page.goto('/admin/users')
  await expect(page).toHaveURL(/\/login$/)

  // Signed in, the landing page is not shown again. (LANDING = null is covered by the unit tests.)
  await signInAsAdmin(page)
  await page.goto('/welcome')
  await expect(page).toHaveURL(/\/$/)
  await expect(navLink(page, 'Control Center')).toBeVisible()
})

test('signing in and out in one tab does the same in the other tabs', async ({ page, context }) => {
  const other = await context.newPage()
  await other.goto('/login')
  await expect(other.getByRole('button', { name: 'Sign in' })).toBeVisible()

  await signInAsAdmin(page)
  // The waiting tab moves into the app without a reload.
  await expect(navLink(other, 'Control Center')).toBeVisible()

  await other.goto('/admin/users')
  await signOut(page)
  await expect(other).toHaveURL(/\/login$/)
  await expect(other.getByText('You signed out in another tab.')).toBeVisible()
})
