import { expect, test } from '@playwright/test'

import { ADMIN } from './env'
import { signInAsAdmin } from './helpers'

test('administrators can find failed sign-ins in the audit log', async ({ page, request }) => {
  await request.post('/api/v1/auth/login', {
    data: { username: ADMIN.username, password: 'wrong-password-for-audit' },
  })

  await signInAsAdmin(page)
  await page.getByRole('link', { name: 'Audit log' }).click()
  await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible()
  await page.getByLabel('Outcome').selectOption('failure')

  const failed = page.getByRole('row').filter({ hasText: 'auth.login' }).first()
  await expect(failed).toContainText('Failure')
  await failed.getByRole('button', { name: /^Details for event/ }).click()

  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('wrong_password')
  await expect(dialog).toContainText('Request ID')
  await dialog.getByRole('button', { name: 'Close' }).first().click()
  await expect(dialog).toBeHidden()
})
