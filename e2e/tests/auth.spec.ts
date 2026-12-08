import { expect, test } from '@playwright/test'

import { ADMIN } from './env'
import { signIn, signInAsAdmin, signOut } from './helpers'

test('a wrong password is refused without revealing which part was wrong', async ({ page }) => {
  await signIn(page, ADMIN.username, 'not-the-password')

  await expect(page.getByText('The username or password is incorrect')).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
})

test('an administrator signs in, survives a reload and signs out', async ({ page }) => {
  await signInAsAdmin(page)

  await page.reload()
  await expect(page.getByRole('link', { name: 'Users' })).toBeVisible()

  await signOut(page)
  await page.goto('/admin/users')
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
})

test('the chosen colour theme is applied and remembered', async ({ page }) => {
  await signInAsAdmin(page)

  await page.getByRole('button', { name: /^Colour theme/ }).click()
  await page.getByRole('menuitem', { name: 'Dark' }).click()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)

  await page.reload()
  await expect(page.locator('html')).toHaveClass(/\bdark\b/)

  await page.getByRole('button', { name: /^Colour theme/ }).click()
  await page.getByRole('menuitem', { name: 'Light' }).click()
  await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
})

test('unknown pages show the not-found page inside the app', async ({ page }) => {
  await signInAsAdmin(page)

  await page.goto('/no/such/page')

  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Users' })).toBeVisible()
})
