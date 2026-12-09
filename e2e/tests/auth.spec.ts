import { expect, test } from './fixtures'

import { ADMIN } from './env'
import { navLink, signIn, signInAsAdmin, signOut } from './helpers'

test('a wrong password is refused without revealing which part was wrong', async ({ page }) => {
  await signIn(page, ADMIN.username, 'not-the-password')

  await expect(page.getByText('The username or password is incorrect')).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
})

test('an administrator signs in, survives a reload and signs out', async ({ page }) => {
  await signInAsAdmin(page)

  await page.reload()
  await expect(navLink(page, 'Users')).toBeVisible()

  await signOut(page)
  await page.goto('/admin/users')
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
})

test('unknown pages show the not-found page inside the app', async ({ page }) => {
  await signInAsAdmin(page)

  await page.goto('/no/such/page')

  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await expect(navLink(page, 'Users')).toBeVisible()
})

test('without a landing page (the default), /welcome is an ordinary page behind sign-in', async ({ page }) => {
  await page.goto('/welcome')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByRole('link', { name: /^About / })).toHaveCount(0)

  await signInAsAdmin(page)
  await page.goto('/welcome')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
})
