import { expect, test as base, type Page } from '@playwright/test'

export { expect }

const CSP_MARKER = 'Content Security Policy'

/**
 * Collect Content Security Policy violations reported by `page`. The automatic fixture guards the
 * default page; call this for pages from extra browser contexts and assert the list stays empty.
 */
export async function watchCsp(page: Page): Promise<string[]> {
  const violations: string[] = []
  page.on('console', (message) => {
    if (message.text().includes(CSP_MARKER)) violations.push(message.text())
  })
  // Injected by Playwright before page scripts, so the policy itself does not block it.
  await page.addInitScript((marker) => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`${marker} violation: ${event.violatedDirective} blocked ${event.blockedURI || 'inline'}`)
    })
  }, CSP_MARKER)
  return violations
}

/**
 * Every spec imports `test` from here: it fails the test when the page reports a Content Security
 * Policy violation. The backend enforces CSP on the built app, so a violation means a blocked
 * script, style or font in production. Fix the frontend; never relax the policy to pass.
 */
export const test = base.extend<{ cspGuard: void }>({
  cspGuard: [
    async ({ page }, use) => {
      const violations = await watchCsp(page)
      await use()
      expect(violations, 'Content Security Policy violations').toEqual([])
    },
    { auto: true },
  ],
})