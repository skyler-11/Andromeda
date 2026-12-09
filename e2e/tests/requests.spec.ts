import { ADMIN } from './env'
import { expect, test } from './fixtures'

import { createUserViaApi, navLink, signIn, signInAsAdmin, signInFirstTime, signOut, uniqueName } from './helpers'

const TEMPORARY = 'Temporary-Pass-123'
const CHOSEN = 'Chosen-Pass-456789'

test('a user submits a request, an administrator rejects it with a reason, the user sees why', async ({ page }) => {
  test.setTimeout(90_000)
  const username = uniqueName('e2e.requester')
  const displayName = 'Request Maker'
  const title = `Standing desk ${uniqueName('r')}`
  const reason = 'Not in this year’s budget; ask again in January.'

  await signInAsAdmin(page)
  await createUserViaApi(page, username, displayName, TEMPORARY)
  await signOut(page)

  // The user submits.
  await signInFirstTime(page, username, displayName, TEMPORARY, CHOSEN)
  await navLink(page, 'Requests').click()
  await expect(page.getByRole('tab', { name: 'To review' })).toHaveCount(0)
  await page.getByRole('button', { name: 'New request' }).first().click()
  const form = page.getByRole('dialog', { name: 'New request' })
  await form.getByLabel('Title').fill(title)
  await form.getByLabel('Category').selectOption('equipment')
  await form.getByLabel('Details').fill('For my back.')
  await form.getByRole('button', { name: 'Submit request' }).click()
  await expect(page.getByText('Request submitted')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
  await signOut(page, displayName)

  // The administrator finds it under "To review" and rejects it.
  await signInAsAdmin(page)
  await navLink(page, 'Requests').click()
  await page.getByRole('tab', { name: 'To review' }).click()
  await page.getByRole('searchbox', { name: 'Search' }).fill(title)
  await page.getByRole('link', { name: title }).click()
  await page.getByRole('button', { name: 'Reject' }).click()
  const decision = page.getByRole('dialog', { name: 'Reject request' })
  await decision.getByRole('button', { name: 'Reject' }).click()
  await expect(decision.getByLabel('Reason')).toHaveAttribute('aria-invalid', 'true')
  await decision.getByLabel('Reason').fill(reason)
  await decision.getByRole('button', { name: 'Reject' }).click()
  await expect(page.getByText('Request rejected')).toBeVisible()
  await signOut(page)

  // The user sees the decision and the reason.
  await signIn(page, username, CHOSEN)
  await navLink(page, 'Requests').click()
  const row = page.getByRole('row').filter({ hasText: title })
  await expect(row).toContainText('Rejected')
  await row.getByRole('link', { name: title }).click()
  // The CLI-created administrator's display name is its username.
  await expect(page.getByText(`Rejected by ${ADMIN.username}`, { exact: false }).first()).toBeVisible()
  // The timeline beside the request ends with the decision.
  await expect(page.getByRole('list', { name: 'Timeline' }).getByRole('listitem').last()).toContainText(`Rejected by ${ADMIN.username}`)
  await expect(page.getByText(reason)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cancel request' })).toHaveCount(0)
})
