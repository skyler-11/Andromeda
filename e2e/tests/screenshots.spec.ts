/**
 * Design-review screenshots, light and dark, at 1440px, 1920px and 390px. Skipped unless
 * SCREENSHOTS_DIR names an output folder:
 *
 *   $env:SCREENSHOTS_DIR = 'C:\path\to\folder'; npx playwright test screenshots
 *
 * Runs against the same temporary server and database as the rest of the suite.
 */
import type { Page } from '@playwright/test'
import { join } from 'node:path'

import { ADMIN, STORAGE_PREFIX } from './env'
import { expect, test, watchCsp } from './fixtures'
import { signIn } from './helpers'

const DIR = process.env.SCREENSHOTS_DIR ?? ''
const WIDTHS = [1440, 1920, 390] as const
const HEIGHT = { 1440: 900, 1920: 1080, 390: 844 } as const

test.skip(!DIR, 'Set SCREENSHOTS_DIR to take the design-review screenshots')

/** A JSON call with the session's CSRF token, as the app makes it. */
async function call(page: Page, method: 'POST' | 'PUT', path: string, data: unknown) {
  const meta = (await (await page.request.get('/api/v1/meta')).json()).data
  const csrf = (await page.context().cookies()).find((cookie) => cookie.name === meta.auth.csrfCookie)?.value ?? ''
  const response = await page.request.fetch(path, { method, headers: { [meta.auth.csrfHeader]: csrf }, data })
  expect(response.ok(), await response.text()).toBe(true)
  return (await response.json()).data
}

const preferences = (page: Page, theme: string, layout = 'sidebar') =>
  call(page, 'PUT', '/api/v1/auth/preferences', { theme, accent: null, customAccent: null, layout, density: 'comfortable' })

// System health's monitoring tabs, light and dark, desktop and phone:
//   npx playwright test screenshots -g "observability"
for (const theme of ['dark', 'light'] as const) {
  test(`observability screenshots, ${theme}`, async ({ browser }) => {
    test.setTimeout(300_000)
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: theme, reducedMotion: 'reduce' })
    const page = await context.newPage()
    const violations = await watchCsp(page)
    await page.addInitScript(([key, mode]) => window.localStorage.setItem(key, mode), [`${STORAGE_PREFIX}:theme`, theme])
    const shot = async (width: number, name: string, fullPage = true) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: join(DIR, `${theme}-${width}-${name}.png`), fullPage })
    }

    try {
      await signIn(page)
      await expect(page.getByRole('navigation', { name: 'Main' }).first()).toBeAttached()
      await preferences(page, theme)
      // Some traffic and page loads, so the charts and Web Vitals have something to show.
      for (const path of ['/', '/admin/users', '/requests', '/help', '/']) {
        await page.goto(path)
        await page.waitForTimeout(400)
      }
      // A review step with something to delete needs old audit events; a fresh run has none.
      await page.route(/\/api\/v1\/audit\/events\?.*until=/, (route) =>
        route.fulfill({ json: { status: 'success', code: 200, message: 'OK', data: { items: [], page: 1, pageSize: 1, total: 1234, totalPages: 1234 } } }),
      )

      for (const width of [1440, 390] as const) {
        await page.setViewportSize({ width, height: HEIGHT[width] })

        await page.goto('/admin/system')
        await expect(page.getByRole('region', { name: 'Last 5 minutes' })).toBeVisible()
        await expect(page.getByRole('list', { name: 'Dependency checks' })).toBeVisible()
        await shot(width, '20-obs-overview')

        await page.goto('/admin/system?tab=performance')
        await expect(page.getByRole('img', { name: 'Requests per minute' })).toBeVisible()
        // The runtime charts need two monitor samples; the tab polls every 15 s.
        await expect(page.getByRole('img', { name: 'Memory' })).toBeVisible({ timeout: 30_000 })
        await page.waitForTimeout(800)
        await shot(width, '21-obs-performance')

        await page.goto('/admin/system?tab=alerts')
        await expect(page.getByText('Alert emails')).toBeVisible()
        await shot(width, '22-obs-alerts')

        await page.goto('/admin/system?tab=logs')
        await expect(page.getByRole('table', { name: 'Server log lines, newest first' })).toBeVisible()
        await page.getByRole('switch', { name: 'Live' }).click()
        await expect(page.getByRole('status').filter({ hasText: 'Live view status' })).toContainText('Live')
        await page.request.get('/api/v1/meta')
        await page.waitForTimeout(1500)
        await shot(width, '23-obs-logs-live', false)
        await page.getByRole('button', { name: 'Export' }).click()
        await expect(page.getByRole('dialog', { name: 'Export log lines' }).getByLabel('Format')).toBeVisible()
        await page.waitForTimeout(400)
        await shot(width, '23b-obs-logs-export', false)
        await page.keyboard.press('Escape')

        await page.goto('/admin/system?tab=retention')
        await expect(page.getByRole('table', { name: 'Log files' })).toBeVisible()
        await shot(width, '24-obs-retention')
        const audit = page.getByRole('region', { name: 'Delete old audit events' })
        const day = new Date(Date.now() - 90 * 24 * 3600 * 1000)
        await audit.getByLabel('Delete everything before').fill(day.toISOString().slice(0, 10))
        await audit.getByRole('button', { name: 'Review' }).click()
        await expect(audit.getByText('1,234 events will be deleted.')).toBeVisible()
        await audit.scrollIntoViewIfNeeded()
        await shot(width, '25-obs-retention-review')
        await audit.getByRole('button', { name: 'Continue' }).click()
        await audit.getByLabel('Type DELETE to confirm').fill('DEL')
        await shot(width, '26-obs-retention-confirm')
      }
    } finally {
      expect(violations, 'Content Security Policy violations (observability screenshots)').toEqual([])
      await context.close()
    }
  })
}

for (const theme of ['dark', 'light'] as const) {
  test(`design review screenshots, ${theme}`, async ({ browser }) => {
    test.setTimeout(600_000)
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: theme, reducedMotion: 'reduce' })
    const page = await context.newPage()
    const violations = await watchCsp(page)
    // Signed-out pages use the browser's stored theme; signed-in pages the account's.
    await page.addInitScript(([key, mode]) => window.localStorage.setItem(key, mode), [`${STORAGE_PREFIX}:theme`, theme])
    const shot = async (width: number, name: string, fullPage = true) => {
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: join(DIR, `${theme}-${width}-${name}.png`), fullPage })
    }

    try {
      await signIn(page)
      await expect(page.getByRole('navigation', { name: 'Main' }).first()).toBeAttached()
      await preferences(page, theme)
      // The Requests example is gone in apps created with tools/new_app.py --remove-requests.
      const hasRequests = (await page.request.get('/api/v1/requests')).ok()
      const request = hasRequests && await call(page, 'POST', '/api/v1/requests', {
        title: 'Second monitor for the front desk',
        category: 'equipment',
        details: 'The current one flickers after an hour. A 27-inch screen would also let us show the queue and the booking form side by side.',
      })

      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: HEIGHT[width] })
        const phone = width < 1024

        await page.goto('/')
        await page.getByRole('button', { name: ADMIN.username, exact: true }).click()
        await page.getByRole('menuitem', { name: 'Sign out' }).click()
        // Sign-out lands on the landing page; the screenshot is of the sign-in form itself.
        await expect(page).toHaveURL(/\/welcome$/)
        await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible()
        await shot(width, '00-landing', false)
        await page.goto('/login')
        await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
        await shot(width, '01-sign-in', false)
        await page.getByLabel('Username').fill(ADMIN.username)
        await page.getByLabel('Password', { exact: true }).fill(ADMIN.password)
        await page.getByRole('button', { name: 'Sign in' }).click()

        await expect(page.getByRole('heading', { level: 1, name: /^Good / })).toBeVisible()
        await expect(page.getByRole('heading', { name: 'At a glance' })).toBeVisible()
        await page.waitForTimeout(1500)
        await shot(width, '02-home')

        await page.goto('/admin/users')
        await expect(page.getByRole('cell', { name: ADMIN.username }).first()).toBeVisible()
        await shot(width, '03-users')
        await page.getByRole('button', { name: 'Add user' }).click()
        await expect(page.getByRole('dialog', { name: 'Add user' }).getByLabel('Username')).toBeFocused()
        await page.waitForTimeout(600)
        await shot(width, '04-users-add-dialog', false)
        await page.keyboard.press('Escape')

        await page.goto('/account/password')
        await expect(page.getByRole('heading', { level: 1, name: 'Change password' })).toBeVisible()
        await shot(width, '05-change-password')

        await page.goto('/admin/system')
        await expect(page.getByRole('tablist', { name: 'System health sections' })).toBeVisible()
        await expect(page.getByText(/Updated/).first()).toBeVisible()
        await shot(width, '06-system-health-overview')
        await page.goto('/admin/system?tab=logs')
        await expect(page.getByRole('table', { name: 'Server log lines, newest first' })).toBeVisible()
        await shot(width, '07-system-health-logs', false)

        if (request) {
          await page.goto('/requests')
          await expect(page.getByRole('link', { name: 'Second monitor for the front desk' }).first()).toBeVisible()
          await shot(width, '08-requests')
          await page.goto(`/requests/${request.id}`)
          await expect(page.getByRole('list', { name: 'Timeline' })).toBeVisible()
          await shot(width, '09-request-detail')
        }

        await page.goto('/whats-new/1.2.1')
        await expect(page.getByRole('heading', { level: 2, name: 'Version 1.2.1' })).toBeVisible()
        await shot(width, '10-whats-new')
        if (phone) {
          await page.getByRole('button', { name: /^All releases/ }).click()
          await shot(width, '10b-whats-new-rail-open')
        }

        await page.goto('/')
        await page.getByRole('button', { name: 'Personalize' }).click()
        await expect(page.getByText('Accent colour')).toBeVisible()
        await page.waitForTimeout(600)
        await shot(width, '11-personalize', false)
        await page.keyboard.press('Escape')

        if (phone) {
          await page.getByRole('button', { name: 'Open navigation' }).click()
          await expect(page.getByRole('dialog').getByRole('navigation', { name: 'Main' })).toBeVisible()
          await page.waitForTimeout(600)
          await shot(width, '12-navigation-drawer', false)
          await page.keyboard.press('Escape')
        } else {
          await preferences(page, theme, 'top')
          await page.goto('/admin/users')
          await expect(page.getByRole('cell', { name: ADMIN.username }).first()).toBeVisible()
          await shot(width, '12-top-navigation', false)
          await preferences(page, theme, 'sidebar')

          await page.goto('/admin/system')
          await expect(page.getByText(/Updated/).first()).toBeVisible()
          await page.getByRole('button', { name: 'Collapse sidebar' }).click()
          await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible()
          await shot(width, '13-sidebar-collapsed', false)
          await page.getByRole('button', { name: 'Expand sidebar' }).click()
        }
      }
    } finally {
      expect(violations, 'Content Security Policy violations (screenshots)').toEqual([])
      await context.close()
    }
  })
}
