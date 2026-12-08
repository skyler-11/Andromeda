import { expect, test } from './fixtures'

test('a bogus set-password link is refused and its token leaves the address bar', async ({ page }) => {
  const response = await page.goto('/set-password#token=bogus')

  // The real policy is in force for these specs; the fixture fails on any violation.
  expect(response?.headers()['content-security-policy']).toContain("script-src 'self'")
  await expect(page.getByRole('heading', { name: 'This link cannot be used' })).toBeVisible()
  await expect(page.getByLabel('New password')).toHaveCount(0)
  await expect(page).toHaveURL(/\/set-password$/)
  expect(await page.evaluate(() => window.location.hash)).toBe('')
})