import { ADMIN } from './env'
import { expect, test } from './fixtures'

import { openAdmin, signInAsAdmin, uniqueName } from './helpers'

/** Today as a native date value in the browser's time zone (the test runs on the server's machine). */
function today(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

test('System health shows live signals and dependencies, and an alert can be acknowledged', async ({ page }) => {
  test.setTimeout(90_000)
  await signInAsAdmin(page)
  await openAdmin(page, 'System health')

  await expect(page.getByRole('region', { name: 'Last 5 minutes' })).toBeVisible()
  await openAdmin(page, 'Health checks')
  const dependencies = page.getByRole('table', { name: 'Dependency checks' })
  await expect(dependencies.getByRole('row').filter({ hasText: 'Database' })).toContainText('Up')
  await page.getByRole('button', { name: 'Check now' }).click()
  await expect(page.getByText('Dependencies checked.')).toBeVisible()
  // The e2e mail server is unreachable on purpose: an optional dependency, shown down.
  await expect(dependencies.getByRole('row').filter({ hasText: 'Mail server' })).toContainText('Down')

  // The monitor (every 5 s here) opens a warning for it; the overview polls and shows the banner.
  await openAdmin(page, 'System health')
  await expect(async () => {
    await page.getByRole('button', { name: 'Refresh' }).click()
    await expect(page.getByRole('link', { name: 'Review alerts' })).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 45_000 })
  await page.getByRole('link', { name: 'Review alerts' }).click()
  await expect(page).toHaveURL(/[?&]tab=alerts/)
  await expect(page.getByRole('navigation', { name: 'Control Center sections' }).getByRole('link', { name: 'Alerts' })).toHaveAttribute('aria-current', 'page')

  const row = page.getByRole('row').filter({ hasText: 'Dependency down: Mail server' })
  await expect(row).toContainText('Warning')
  await row.getByRole('button', { name: 'Acknowledge Dependency down: Mail server' }).click()
  await expect(row).toContainText(ADMIN.username)
  await expect(row.getByRole('button', { name: /^Acknowledge/ })).toHaveCount(0)
  await expect(page.getByText(/No one is emailed about alerts/)).toBeVisible()

  // The alert email's link opens the same tab.
  await page.goto('/admin/system?tab=alerts')
  await expect(page.getByRole('navigation', { name: 'Control Center sections' }).getByRole('link', { name: 'Alerts' })).toHaveAttribute('aria-current', 'page')
})

test('System health → Logs follows the log live and exports lines', async ({ page }) => {
  test.setTimeout(60_000)
  await signInAsAdmin(page)
  await page.goto('/admin/system?tab=logs')
  await expect(page.getByRole('table', { name: 'Server log lines, newest first' })).toBeVisible()

  await page.getByRole('switch', { name: 'Live' }).click()
  // Served by uvicorn directly, so nothing buffers the stream and the live view connects.
  await expect(page.getByRole('status').filter({ hasText: 'Live view status' })).toContainText('Live')

  const requestId = uniqueName('e2e-live').replace(/[^A-Za-z0-9._-]/g, '')
  await page.getByRole('searchbox', { name: 'Request ID' }).fill(requestId)
  await expect(page.getByText('No log lines match')).toBeVisible()
  const response = await page.request.get('/api/v1/meta', { headers: { 'X-Request-ID': requestId } })
  expect(response.ok()).toBe(true)
  const line = page.getByRole('row').filter({ hasText: 'GET /api/v1/meta 200' })
  await expect(line).toHaveCount(1)
  // Named by the shortened ID the button shows; the full ID is its description.
  const filter = line.getByRole('button', { name: `Show only lines for request ${requestId.slice(0, 12)}` })
  await expect(filter).toBeVisible()
  await expect(filter).toHaveAccessibleDescription(requestId)

  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Live view status' })).toContainText('Paused')
  await page.getByRole('button', { name: 'Resume' }).click()

  await page.getByRole('button', { name: 'Export' }).click()
  const dialog = page.getByRole('dialog', { name: 'Export log lines' })
  await dialog.getByLabel('Format').selectOption('jsonl')
  const download = page.waitForEvent('download')
  await dialog.getByRole('button', { name: 'Download' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/-logs-.+\.jsonl$/)
  const content = await (await file.createReadStream()).toArray()
  const lines = Buffer.concat(content).toString('utf8').trim().split('\n')
  expect(lines.length).toBeGreaterThan(0)
  expect(lines.some((text) => text.includes(requestId))).toBe(true)
  await expect(dialog).toHaveCount(0)
})

test('System health → Retention lists log files and guards deletion', async ({ page }) => {
  await signInAsAdmin(page)
  await page.goto('/admin/system?tab=retention')
  const files = page.getByRole('table', { name: 'Log files' })
  await expect(files.getByRole('row').filter({ hasText: 'Active' })).toHaveCount(1)

  // Only the active file exists in a fresh run, and it is never deleted.
  const logs = page.getByRole('region', { name: 'Delete old log files' })
  await logs.getByLabel('Delete everything before').fill(today())
  await logs.getByRole('button', { name: 'Review' }).click()
  await expect(logs.getByText(/No rotated log file was last written before the cut-off/)).toBeVisible()
  await expect(logs.getByRole('button', { name: 'Continue' })).toBeDisabled()
  await expect(logs.getByRole('button', { name: 'Export lines first (CSV)' })).toBeVisible()

  // The audit module is on in the e2e server, so its panel is there; the trail starts today.
  const audit = page.getByRole('region', { name: 'Delete old audit events' })
  await audit.getByLabel('Delete everything before').fill(today())
  await audit.getByRole('button', { name: 'Review' }).click()
  await expect(audit.getByText(/No audit events occurred before the cut-off/)).toBeVisible()
  await expect(audit.getByRole('button', { name: 'Continue' })).toBeDisabled()
})
