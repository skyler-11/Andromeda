import { expect, test } from '@playwright/test'

import { signIn, signInAsAdmin, signOut, uniqueName } from './helpers'

test('a new user must replace the temporary password and sees no administration', async ({
  page,
}) => {
  const username = uniqueName('e2e.user')
  const temporary = 'Temporary-Pass-123'
  const chosen = 'Chosen-Pass-456789'

  await signInAsAdmin(page)
  await page.getByRole('link', { name: 'Users' }).click()
  await page.getByRole('button', { name: 'Add user' }).click()
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Display name').fill('E2E User')
  await page.getByLabel('Temporary password').fill(temporary)
  await page.getByRole('button', { name: 'Create user' }).click()
  await expect(page.getByRole('cell', { name: username, exact: true })).toBeVisible()
  await signOut(page)

  await signIn(page, username, temporary)
  await expect(page.getByRole('heading', { name: 'Change password' })).toBeVisible()
  await page.getByLabel('Current password').fill(temporary)
  await page.getByLabel('New password', { exact: true }).fill(chosen)
  await page.getByLabel('Repeat new password').fill(chosen)
  await page.getByRole('button', { name: 'Change password' }).click()

  await expect(page.getByRole('button', { name: 'E2E User', exact: true })).toBeVisible()
  for (const adminLink of ['Users', 'Audit log', 'Email']) {
    await expect(page.getByRole('link', { name: adminLink })).toHaveCount(0)
  }
  await page.goto('/admin/users')
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible()
  await page.goto('/admin/audit')
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible()
})
