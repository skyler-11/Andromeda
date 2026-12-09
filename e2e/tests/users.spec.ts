import { expect, test } from './fixtures'

import { createUserViaApi, navLink, signIn, signInAsAdmin, signOut, uniqueName } from './helpers'

test('a new user must replace the temporary password and sees no administration', async ({
  page,
}) => {
  const username = uniqueName('e2e.user')
  const temporary = 'Temporary-Pass-123'
  const chosen = 'Chosen-Pass-456789'

  await signInAsAdmin(page)
  await navLink(page, 'Users').click()
  await page.getByRole('button', { name: 'Add user' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add user' })
  await dialog.getByLabel('Username').fill(username)
  await dialog.getByLabel('Display name').fill('E2E User')
  await dialog.getByLabel('Temporary password').fill(temporary)
  await dialog.getByRole('button', { name: 'Create user' }).click()
  await expect(dialog).toHaveCount(0)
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

test('filters users by status and deletes an account that never signed in', async ({ page }) => {
  const username = uniqueName('e2e.delete')

  await signInAsAdmin(page)
  await createUserViaApi(page, username, 'E2E Delete Me', 'Temporary-Pass-123')
  await navLink(page, 'Users').click()

  await page.getByLabel('Search users').fill(username)
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  const row = page.getByRole('row', { name: /E2E Delete Me/ })
  await expect(row).toBeVisible()
  await expect(row).toContainText('Never')

  // Filters live in the address, so a reload keeps them.
  await page.getByLabel('Status').selectOption('inactive')
  await expect(page).toHaveURL(/status=inactive/)
  await expect(page.getByText('No users found.')).toBeVisible()
  await page.getByLabel('Status').selectOption('active')
  await expect(page).toHaveURL(/status=active/)
  await page.reload()
  await expect(page.getByLabel('Status')).toHaveValue('active')
  await expect(row).toBeVisible()

  // The row buttons fold into a "More actions" menu when the table is too wide for the window.
  const deleteButton = row.getByRole('button', { name: `Delete ${username}`, exact: true })
  if (await deleteButton.isVisible()) await deleteButton.click()
  else {
    await row.getByRole('button', { name: /More actions/ }).click()
    await page.getByRole('menuitem', { name: `Delete ${username}` }).click()
  }
  const confirm = page.getByRole('alertdialog', { name: `Delete ${username}?` })
  await expect(confirm).toContainText('Accounts that never signed in are removed.')
  await confirm.getByRole('button', { name: 'Delete user' }).click()

  await expect(page.getByText(`Deleted ${username}. The account never signed in, so it was removed.`)).toBeVisible()
  await expect(row).toHaveCount(0)
  await expect(page.getByText('No users found.')).toBeVisible()
})
