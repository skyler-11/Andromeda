/**
 * Automated accessibility checks (axe-core, WCAG 2.0 and 2.1 levels A and AA) of the key pages in
 * the light and the dark theme. A "serious" or "critical" violation fails the test; "minor" and
 * "moderate" ones are printed and attached to the report for review. Fix the page, not the scan:
 * an element may be excluded only with a comment saying why axe is wrong about it.
 *
 * Automated rules find roughly a third of accessibility problems; keyboard and screen-reader
 * behaviour is covered by the other specs and by manual review.
 */
import AxeBuilder from '@axe-core/playwright'
import type { Page, TestInfo } from '@playwright/test'

import { ADMIN, HAS_REQUESTS, STORAGE_PREFIX } from './env'
import { expect, test } from './fixtures'
import { callApi, createUserViaApi, signInAsAdmin, uniqueName } from './helpers'

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
const BLOCKING = new Set(['serious', 'critical'])

type Theme = 'light' | 'dark'
type Violation = Awaited<ReturnType<AxeBuilder['analyze']>>['violations'][number]

function describe(violations: Violation[]): string {
  return violations
    .map((violation) => {
      const nodes = violation.nodes
        .map((node) => `    ${node.target.join(' ')}\n      ${(node.failureSummary ?? '').replaceAll('\n', '\n      ')}`)
        .join('\n')
      return `  [${violation.impact}] ${violation.id}: ${violation.help}\n${nodes}`
    })
    .join('\n')
}

/** Scan the page as it is now; fail (softly, so every page is reported) on blocking violations. */
async function scan(page: Page, testInfo: TestInfo, name: string) {
  await page.evaluate(async () => {
    const enteringPage = document.querySelector('.animate-page-in')
    if (enteringPage) {
      await Promise.all(
        enteringPage.getAnimations().map((animation) => animation.finished.catch(() => undefined)),
      )
    }
  })
  // Contrast is measured after the route entrance and with the final fonts.
  await page.evaluate(() => document.fonts.ready)
  const results = await new AxeBuilder({ page })
    .withTags(WCAG_TAGS)
    // Headless UI's focus guards around a portalled popover panel (Personalize): 1px buttons
    // marked aria-hidden that move focus on into the panel or back to its button the moment they
    // receive it, so the tab order follows the panel. Focus never rests on them and they hold no
    // content, so axe's aria-hidden-focus report is a false positive for them alone.
    .exclude('[data-headlessui-focus-guard]')
    .analyze()
  const blocking = results.violations.filter((violation) => BLOCKING.has(violation.impact ?? ''))
  const advisory = results.violations.filter((violation) => !BLOCKING.has(violation.impact ?? ''))
  if (results.violations.length > 0) {
    await testInfo.attach(`axe ${name}`, { body: JSON.stringify(results.violations, null, 2), contentType: 'application/json' })
  }
  if (advisory.length > 0) console.log(`axe (info, not failing) ${name}:\n${describe(advisory)}`)
  const summary = blocking.map((violation) => `${violation.id} (${violation.nodes.length})`)
  expect.soft(summary, `serious or critical accessibility violations on ${name}:\n${describe(blocking)}`).toEqual([])
}

/** The signed-in theme comes from the account; set it for the test and put the original back. */
async function useAccountTheme(page: Page, theme: Theme): Promise<() => Promise<unknown>> {
  const original = (await (await page.request.get('/api/v1/auth/me')).json()).data.preferences
  await callApi(page, 'PUT', '/api/v1/auth/preferences', { ...original, theme })
  return () => callApi(page, 'PUT', '/api/v1/auth/preferences', original)
}

async function expectTheme(page: Page, theme: Theme) {
  if (theme === 'dark') await expect(page.locator('html')).toHaveClass(/\bdark\b/)
  else await expect(page.locator('html')).not.toHaveClass(/\bdark\b/)
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(`accessibility, ${theme} theme`, () => {
    test.use({ colorScheme: theme, reducedMotion: 'reduce' })

    test.beforeEach(async ({ page }) => {
      // Signed-out pages use the browser's stored theme; signed-in pages the account's.
      await page.addInitScript(([key, mode]) => window.localStorage.setItem(key, mode), [`${STORAGE_PREFIX}:theme`, theme])
    })

    test('signed-out pages', async ({ page }, testInfo) => {
      await page.goto('/')
      await expect(page).toHaveURL(/\/(welcome|login)$/)
      // The landing page is optional (LANDING in frontend/src/app/brand.ts).
      if (page.url().endsWith('/welcome')) {
        await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible()
        await expectTheme(page, theme)
        await scan(page, testInfo, `landing (${theme})`)
      }

      await page.goto('/login')
      await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
      await expectTheme(page, theme)
      await scan(page, testInfo, `sign-in (${theme})`)

      await page.goto('/set-password#token=bogus')
      await expect(page.getByRole('heading', { name: 'This link cannot be used' })).toBeVisible()
      await scan(page, testInfo, `set-password, unusable link (${theme})`)
    })

    test('signed-in pages', async ({ page }, testInfo) => {
      test.setTimeout(90_000)
      await signInAsAdmin(page)
      const restore = await useAccountTheme(page, theme)
      try {
        await page.goto('/')
        await expect(page.getByRole('heading', { level: 1, name: /^Good / })).toBeVisible()
        await expect(page.getByRole('heading', { name: 'At a glance' })).toBeVisible()
        await expectTheme(page, theme)
        await scan(page, testInfo, `home (${theme})`)

        await page.getByRole('button', { name: 'Personalize' }).click()
        await expect(page.getByRole('group', { name: 'Theme' })).toBeVisible()
        await scan(page, testInfo, `Personalize (${theme})`)
        await page.keyboard.press('Escape')

        await page.goto('/help')
        await expect(page.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible()
        await scan(page, testInfo, `help (${theme})`)

        await page.goto('/whats-new')
        await expect(page.getByRole('heading', { level: 2, name: /^Version / })).toBeVisible()
        await scan(page, testInfo, `What's new (${theme})`)

        await page.goto('/account/password')
        await expect(page.getByRole('heading', { level: 1, name: 'Change password' })).toBeVisible()
        await scan(page, testInfo, `change password (${theme})`)

        await page.goto('/account/sessions')
        await expect(page.getByRole('heading', { name: 'Signed-in devices' })).toBeVisible()
        await expect(page.getByText(/This device/i).first()).toBeVisible()
        await scan(page, testInfo, `signed-in devices (${theme})`)

        await page.goto('/no-such-page')
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
        await scan(page, testInfo, `not found (${theme})`)
      } finally {
        await restore()
      }
    })

    test('administration pages', async ({ page }, testInfo) => {
      test.setTimeout(90_000)
      await signInAsAdmin(page)
      // Someone else to select: an administrator's own row cannot be.
      const other = uniqueName('e2e.a11y')
      await createUserViaApi(page, other, 'Accessibility Check', 'Temporary-Pass-123')
      const restore = await useAccountTheme(page, theme)
      try {
        await page.goto('/admin')
        await expect(page.getByRole('heading', { name: 'Control Center' })).toBeVisible()
        await expectTheme(page, theme)
        await scan(page, testInfo, `Control Center (${theme})`)

        await page.goto('/admin/users')
        await expect(page.getByRole('cell', { name: ADMIN.username }).first()).toBeVisible()
        await expectTheme(page, theme)
        await scan(page, testInfo, `users (${theme})`)

        // A selected row (accent tint) and the bulk-actions bar.
        await page.getByRole('checkbox', { name: `Select ${other}`, exact: true }).check()
        await expect(page.getByText('1 selected')).toBeVisible()
        await scan(page, testInfo, `users, row selected (${theme})`)
        await page.getByRole('button', { name: 'Clear selection' }).click()

        await page.getByRole('button', { name: 'Add user' }).click()
        await expect(page.getByRole('dialog', { name: 'Add user' }).getByLabel('Username')).toBeFocused()
        await scan(page, testInfo, `users, add-user dialog (${theme})`)
        await page.keyboard.press('Escape')

        await page.goto('/admin/system')
        await expect(page.getByRole('navigation', { name: 'Control Center sections' })).toBeVisible()
        await expect(page.getByText(/Updated/).first()).toBeVisible()
        await scan(page, testInfo, `System Health overview (${theme})`)

        await page.goto('/admin/system?tab=logs')
        await expect(page.getByRole('table', { name: 'Server log lines, newest first' })).toBeVisible()
        await scan(page, testInfo, `System Health logs (${theme})`)
      } finally {
        await restore()
      }
    })

    test('Requests example pages', async ({ page }, testInfo) => {
      test.skip(!HAS_REQUESTS, 'The Requests example was removed from this app')
      await signInAsAdmin(page)
      const restore = await useAccountTheme(page, theme)
      try {
        const request = await callApi(page, 'POST', '/api/v1/requests', {
          title: `Accessibility check, ${theme}`,
          category: 'equipment',
          details: 'Made-up request for the accessibility scan.',
        })
        await page.goto('/requests')
        await expect(page.getByRole('link', { name: `Accessibility check, ${theme}` }).first()).toBeVisible()
        await expectTheme(page, theme)
        await scan(page, testInfo, `requests (${theme})`)

        await page.goto(`/requests/${request.id}`)
        await expect(page.getByRole('list', { name: 'Timeline' })).toBeVisible()
        await scan(page, testInfo, `request detail (${theme})`)
      } finally {
        await restore()
      }
    })
  })
}
