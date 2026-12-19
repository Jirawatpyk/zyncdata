import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

/**
 * Landing page ("C: Arc gateway"), signed out, against the seed data:
 * TINEDY and ENEOS have a NULL status (cards), every other system is coming soon (chips).
 */
test.describe('Landing Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
  })

  test('renders the header, hero, systems, closing section and footer', async ({ page }) => {
    const nav = page.getByRole('navigation', { name: 'Main' })
    await expect(nav.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/auth/login')
    await expect(nav.getByRole('link', { name: 'Systems' })).toHaveAttribute('href', '#systems')

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    // hero form (signed out)
    await expect(page.locator('#talk')).toBeVisible()
    await expect(page.locator('#h-name')).toBeVisible()

    await expect(page.getByRole('region', { name: 'Systems' })).toBeVisible()
    await expect(page.locator('#contact-h')).toBeVisible()
    await expect(page.locator('#c-name')).toBeVisible()
    await expect(page.locator('footer')).toBeVisible()
  })

  test('systems are grouped in one row per business line', async ({ page }) => {
    const systems = page.locator('#systems')
    const rows = systems.locator('.row')
    await expect(rows.first()).toBeVisible()
    expect(await rows.count()).toBeGreaterThanOrEqual(3)
    await expect(systems.getByRole('heading', { level: 3, name: 'DxT Smart Platform' })).toBeVisible()
    await expect(systems.getByRole('heading', { level: 3, name: 'DxT Solutions' })).toBeVisible()
    await expect(systems.getByRole('heading', { level: 3, name: 'DxT Game' })).toBeVisible()
  })

  test('signed out: system cards go to sign-in with a return target, never to a system URL', async ({ page }) => {
    const cards = page.locator('#systems a.scd')
    expect(await cards.count()).toBeGreaterThan(0)
    for (const href of await cards.evaluateAll((els) => els.map((el) => el.getAttribute('href')))) {
      expect(href).toMatch(/^\/auth\/login\?next=%2F%23sy-[0-9a-f-]+$/)
    }
    // the page carries no system URL at all (seed URLs)
    const html = await page.content()
    for (const host of ['tinedy.zyncdata.app', 'eneos.zyncdata.app', 'ba-sls.eqho.dev', 'voca.dxt-ai.com']) {
      expect(html).not.toContain(host)
    }
    // coming-soon chips carry no details link signed out
    await expect(page.locator('#systems a.clnk')).toHaveCount(0)
    expect(html).not.toContain('/coming-soon')
  })

  test('a signed-out card link names the system and its status', async ({ page }) => {
    const tinedy = page.getByRole('link', { name: /^TINEDY, .+\. Sign in to open/ })
    await expect(tinedy).toBeVisible()
    const id = await tinedy.getAttribute('id')
    expect(id).toMatch(/^sy-/)
    await expect(tinedy).toHaveAttribute('href', `/auth/login?next=${encodeURIComponent(`/#${id}`)}`)
  })

  test('"In the pipeline" chips: hover shows the description, Escape closes it, a tap pins it', async ({ page }) => {
    const chip = page.locator('#systems').getByRole('button', { name: 'SLS, Coming soon' })
    await chip.scrollIntoViewIfNeeded()
    await expect(chip).toHaveAttribute('data-on', 'false')
    const pipe = chip.locator('xpath=ancestor::div[contains(@class,"pipe")]')

    // mouse hover opens it (a click on a hovered chip closes it again, as in the comp)
    await chip.hover()
    await expect(chip).toHaveAttribute('data-on', 'true')
    await expect(pipe.locator('.ctip')).toHaveText('Speech & Language Services for enterprise communication')
    await page.keyboard.press('Escape')
    await expect(chip).toHaveAttribute('data-on', 'false')
    await expect(pipe.locator('.ctip')).toHaveCount(0)

    // a tap (click without hover) pins it
    await page.mouse.move(0, 0)
    const other = page.locator('#systems').getByRole('button', { name: 'ELAS, Coming soon' })
    await other.dispatchEvent('click')
    await expect(other).toHaveAttribute('data-on', 'true')
  })

  test('chips: keyboard focus opens the description', async ({ page }) => {
    const chip = page.locator('#systems').getByRole('button', { name: 'SLS, Coming soon' })
    await chip.scrollIntoViewIfNeeded()
    await page.locator('#systems').getByRole('heading', { level: 3, name: 'DxT Smart Platform' }).click()
    // Tab from the row heading into the row: first the TINEDY card, then the chips
    let reached = false
    for (let i = 0; i < 10 && !reached; i++) {
      await page.keyboard.press('Tab')
      reached = await chip.evaluate((el) => el === document.activeElement)
    }
    expect(reached).toBe(true)
    await expect(chip).toHaveAttribute('data-on', 'true')
    await expect(chip).toHaveAccessibleDescription('Speech & Language Services for enterprise communication')
  })

  test('keyboard: skip link first, then the header', async ({ page }) => {
    await page.keyboard.press('Tab')
    await expect(page.locator('a[href="#main-content"]')).toBeFocused()
  })

  test('should have no accessibility violations', async ({ page }) => {
    await page.locator('#systems a.scd').first().waitFor()
    const results = await new AxeBuilder({ page }).analyze()
    if (results.violations.length > 0) {
      const summary = results.violations.map(
        (v) => `  [${v.impact}] ${v.id}: ${v.description} (${v.nodes.length} element(s))`,
      )
      console.log(`Accessibility violations (${results.violations.length} rules):\n${summary.join('\n')}`)
    }
    expect(results.violations).toEqual([])
  })

  test('should load within 3 seconds', async ({ page }) => {
    const start = Date.now()
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    expect(Date.now() - start).toBeLessThan(3000)
  })
})
