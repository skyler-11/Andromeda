import { expect, test } from './fixtures'

import { navLink, signInAsAdmin, uniqueName } from './helpers'

test('an administrator adds a user in the dialog and finds that request in System health → Logs', async ({ page }) => {
  test.setTimeout(60_000)
  const username = uniqueName('e2e.logs')

  await signInAsAdmin(page)
  await navLink(page, 'Users').click()
  await page.getByRole('button', { name: 'Add user' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add user' })
  await expect(dialog.getByLabel('Username')).toBeFocused()
  await dialog.getByLabel('Username').fill(username)
  await dialog.getByLabel('Display name').fill('Logs User')
  await dialog.getByLabel('Temporary password').fill('Temporary-Pass-123')

  const created = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/v1/admin/users' && response.request().method() === 'POST')
  await dialog.getByRole('button', { name: 'Create user' }).click()
  const response = await created
  expect(response.status()).toBe(201)
  const requestId = response.headers()['x-request-id'] ?? ''
  expect(requestId).not.toBe('')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('cell', { name: username, exact: true })).toBeVisible()

  await navLink(page, 'System health').click()
  await page.getByRole('tab', { name: 'Logs' }).click()
  await page.getByRole('searchbox', { name: 'Request ID' }).fill(requestId)

  const table = page.getByRole('table', { name: 'Server log lines, newest first' })
  const access = table.getByRole('row').filter({ hasText: 'http_request' })
  // The access line is written as the response finishes; refresh until it is in the file.
  await expect(async () => {
    await page.getByRole('button', { name: 'Refresh' }).click()
    await expect(access).toHaveCount(1, { timeout: 1_000 })
  }).toPass({ timeout: 15_000 })
  await expect(access).toContainText('POST /api/v1/admin/users 201')

  await access.getByRole('button', { name: /^Show all fields of http_request/ }).click()
  await expect(page.getByText(requestId, { exact: true }).first()).toBeVisible()
  // Every line shown belongs to that request.
  for (const button of await table.getByRole('button', { name: /^Show only lines for request / }).all()) {
    await expect(button).toHaveAttribute('title', requestId)
  }
})
