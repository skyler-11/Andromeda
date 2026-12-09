import type { Page } from '@playwright/test'

import { expect, test, watchCsp } from './fixtures'
import { navLink, signIn, signInAsAdmin } from './helpers'

/** Load a self-hosted face and report whether it arrived (the CSP allows fonts from 'self' only). */
async function fontLoads(page: Page, font: string) {
  return page.evaluate(async (descriptor) => {
    const faces = await document.fonts.load(descriptor)
    return faces.length > 0 && faces.every((face) => face.status === 'loaded')
  }, font)
}

const box = async (page: Page, selector: string) => (await page.locator(selector).boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 }

test('a new browser sees the dark theme from the first paint, with the self-hosted fonts', async ({ browser }) => {
  // The operating system prefers light; dark is still the default until the user chooses.
  const context = await browser.newContext({ colorScheme: 'light' })
  const page = await context.newPage()
  const violations = await watchCsp(page)
  try {
    await page.goto('/login')
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(15, 17, 38)')

    const heading = page.getByRole('heading', { level: 1, name: 'Welcome back' })
    await expect(heading).toBeVisible()
    const type = await heading.evaluate((element) => {
      const style = getComputedStyle(element)
      return { family: style.fontFamily, weight: style.fontWeight, spacing: style.letterSpacing }
    })
    expect(type.family).toContain('Plus Jakarta Sans')
    expect(type.weight).toBe('700')
    expect(type.spacing).toBe('normal')

    expect(await fontLoads(page, '700 40px "Plus Jakarta Sans"')).toBe(true)
    expect(await fontLoads(page, '600 18px "Plus Jakarta Sans"')).toBe(true)
    expect(await fontLoads(page, '400 14px "Inter Variable"')).toBe(true)
    expect(await fontLoads(page, '400 12.5px "Geist Mono"')).toBe(true)
    expect(await fontLoads(page, '500 12.5px "Geist Mono"')).toBe(true)

    // The primary button: the sky gradient with navy text.
    const button = await page.getByRole('button', { name: 'Sign in' }).evaluate((element) => {
      const style = getComputedStyle(element)
      return { image: style.backgroundImage, color: style.color }
    })
    expect(button.image).toContain('linear-gradient')
    expect(button.color).toBe('rgb(15, 17, 38)')
  } finally {
    expect(violations, 'Content Security Policy violations (fresh browser)').toEqual([])
    await context.close()
  }
})

test('sign-in splits into the brand panel and a form column of about 30%, stacked on phones', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/login')
  const panel = await box(page, 'header.brand-panel')
  const form = await box(page, 'main')
  expect(panel.x).toBe(0)
  expect(form.x).toBeCloseTo(panel.width, 0)
  // Between 26 and 36rem, which is 30% of 1440px.
  expect(form.width).toBeGreaterThanOrEqual(416)
  expect(form.width).toBeLessThanOrEqual(576)
  expect(form.width / 1440).toBeCloseTo(0.3, 1)

  await page.setViewportSize({ width: 390, height: 844 })
  const band = await box(page, 'header.brand-panel')
  const below = await box(page, 'main')
  expect(band.width).toBe(390)
  expect(below.y).toBeGreaterThanOrEqual(band.y + band.height - 1)
})

test('the top bar is the brand gradient with white text', async ({ page }) => {
  await signInAsAdmin(page)
  const bar = await page.locator('header.topbar').evaluate((element) => {
    const style = getComputedStyle(element)
    return { image: style.backgroundImage, color: style.color }
  })
  expect(bar.image).toContain('linear-gradient')
  expect(bar.color).toBe('rgb(255, 255, 255)')
  // Each sidebar section has its own tile tint.
  const tints = await page.getByRole('navigation', { name: 'Main' }).locator('li[data-accent]').evaluateAll((items) => [
    ...new Set(items.map((item) => item.getAttribute('data-accent'))),
  ])
  expect(tints).toEqual(['primary', 'companion'])
})

test('System health tabs are pills with a sliding indicator and full keyboard support', async ({ page }) => {
  await signInAsAdmin(page)
  await navLink(page, 'System health').click()
  const tabs = page.getByRole('tablist', { name: 'System health sections' })
  await expect(tabs.getByRole('tab')).toHaveCount(7)
  for (const tab of await tabs.getByRole('tab').all()) await expect(tab.locator('svg')).toHaveCount(1)

  const overview = tabs.getByRole('tab', { name: 'Overview' })
  await overview.focus()
  await page.keyboard.press('ArrowRight')
  const alerts = tabs.getByRole('tab', { name: 'Alerts' })
  await expect(alerts).toBeFocused()
  await expect(alerts).toHaveAttribute('aria-selected', 'true')
  await expect(page).toHaveURL(/\?tab=alerts$/)
  await expect(page.getByRole('tabpanel', { name: 'Alerts' })).toBeVisible()

  // The indicator slides under the selected tab.
  await expect
    .poll(async () => {
      const pill = await box(page, '[data-tab-indicator]')
      const tab = (await alerts.boundingBox()) ?? { x: 0, width: 0 }
      return Math.abs(pill.x - tab.x) < 1.5 && Math.abs(pill.width - tab.width) < 1.5
    })
    .toBe(true)

  await page.keyboard.press('End')
  await expect(tabs.getByRole('tab', { name: 'Retention' })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Home')
  await expect(overview).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('ArrowLeft')
  await expect(tabs.getByRole('tab', { name: 'Retention' })).toBeFocused()
})

test('narrow screens scroll the tabs sideways with faded edges, never a scrollbar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page)
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible()
  await page.goto('/admin/system')
  const list = page.getByRole('tablist', { name: 'System health sections' })
  await expect(list).toHaveAttribute('data-overflow', /end/)
  const overflow = await list.evaluate((element: HTMLElement) => ({
    scrollbar: element.offsetHeight - element.clientHeight,
    fits: element.scrollWidth <= element.clientWidth,
  }))
  expect(overflow.scrollbar).toBe(0)
  expect(overflow.fits).toBe(false)
})

test('pages use the full width up to 1920px, and narrow forms keep a side panel', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1200 })
  await signInAsAdmin(page)
  await navLink(page, 'Users').click()
  const main = await box(page, '#main')
  const table = (await page.getByRole('table', { name: 'Users' }).boundingBox()) ?? { width: 0 }
  expect(main.width).toBeLessThanOrEqual(1920)
  expect(table.width).toBeGreaterThan(1600)

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/account/password')
  const form = (await page.getByRole('button', { name: 'Change password' }).boundingBox()) ?? { x: 0, width: 0 }
  const tips = page.getByRole('complementary', { name: 'A good password' })
  await expect(tips).toBeVisible()
  const panel = (await tips.boundingBox()) ?? { x: 0 }
  // Beside the form, not under it.
  expect(panel.x).toBeGreaterThan(form.x + form.width)
})

test("What's new is a release timeline with an address per release, search and paging", async ({ page }) => {
  await signInAsAdmin(page)
  await page.getByRole('button', { name: 'admin', exact: true }).click()
  await page.getByRole('menuitem', { name: /^What's new/ }).click()
  // The e2e build uses the fixture changelog (scripts/start-server.mjs).
  await expect(page).toHaveURL(/\/whats-new\/1\.3\.0$/)
  await expect(page.getByRole('heading', { level: 2, name: 'Version 1.3.0' })).toBeVisible()
  const rail = page.getByRole('navigation', { name: 'Releases' })
  await expect(rail.getByRole('link', { name: /^1\.3\.0/ })).toHaveAttribute('aria-current', 'page')

  await page.getByRole('link', { name: 'Older release 1.2.1' }).click()
  await expect(page).toHaveURL(/\/whats-new\/1\.2\.1$/)
  await page.getByRole('button', { name: 'Show more' }).click()
  await expect(page.getByRole('button', { name: 'Show less' })).toHaveAttribute('aria-expanded', 'true')

  await rail.getByRole('searchbox', { name: 'Search releases' }).fill('CSV')
  await expect(rail.getByRole('link')).toHaveCount(1)
  await rail.getByRole('link', { name: /^1\.2\.0/ }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Version 1.2.0' })).toBeVisible()

  await page.goto('/whats-new/unreleased')
  await expect(page.getByRole('heading', { level: 2, name: 'Unreleased' })).toBeVisible()

  // Phones: the rail is a disclosure at the top.
  await page.setViewportSize({ width: 390, height: 844 })
  const toggle = rail.getByRole('button', { name: /^All releases \(5\)/ })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(rail.getByRole('link', { name: /^1\.0\.0/ })).toBeHidden()
  await toggle.click()
  await rail.getByRole('link', { name: /^1\.0\.0/ }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'Version 1.0.0' })).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
})
