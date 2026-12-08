import { expect, test } from '@playwright/test'

import { signInAsAdmin, uniqueName } from './helpers'

test('a test email is queued, fails against an unreachable relay and can be retried', async ({
  page,
}) => {
  // The test server points at a closed port with one attempt, so delivery fails within seconds.
  const address = `${uniqueName('ops')}@example.test`

  await signInAsAdmin(page)
  await page.getByRole('link', { name: 'Email' }).click()
  await page.getByRole('button', { name: 'Send test email' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Recipient address').fill(address)
  await dialog.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText(`Test email queued for ${address}.`)).toBeVisible()

  const row = page.getByRole('row').filter({ hasText: address })
  await expect(async () => {
    await page.reload()
    await expect(row).toContainText('Failed', { timeout: 1_000 })
  }).toPass({ timeout: 20_000 })

  await row.getByRole('button', { name: /^Retry "/ }).click()
  await page.getByRole('alertdialog', { name: 'Retry this email?' }).getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByText('Email queued for another attempt.')).toBeVisible()
})

test('an invalid address is reported on the field', async ({ page }) => {
  await signInAsAdmin(page)
  await page.getByRole('link', { name: 'Email' }).click()
  await page.getByRole('button', { name: 'Send test email' }).click()
  const dialog = page.getByRole('dialog')

  await dialog.getByLabel('Recipient address').fill('not-an-address')
  await dialog.getByRole('button', { name: 'Send' }).click()

  await expect(dialog.getByLabel('Recipient address')).toHaveAttribute('aria-invalid', 'true')
})
