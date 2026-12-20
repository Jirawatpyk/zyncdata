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
    // hero actions (signed out): Sign in, then Talk to DxT (the page's one form is in #contact)
    const actions = page.locator('#top .hcta')
    await expect(actions.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/auth/login')
    await expect(actions.getByRole('link', { name: 'Talk to DxT' })).toHaveAttribute('href', '#contact-h')
    await expect(page.locator('#talk')).toHaveCount(0)
    await expect(page.locator('#h-name')).toHaveCount(0)
    await expect(page.locator('form')).toHaveCount(1)

    await expect(page.getByRole('region', { name: 'Systems' })).toBeVisible()
    await expect(page.locator('#contact-h')).toBeVisible()
    await expect(page.locator('#c-name')).toBeVisible()
    await expect(page.locator('footer')).toBeVisible()
  })

  test('"Talk to DxT" lands on the contact heading; the next Tab is the form\'s first field', async ({ page }) => {
    await page.locator('#top .hcta').getByRole('link', { name: 'Talk to DxT' }).press('Enter')
    await expect(page).toHaveURL(/#contact-h$/)
    await expect(page.locator('#contact-h')).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(page.locator('#c-name')).toBeFocused()
  })

  test('the spine ends at the DxT node in #contact: one segment, no bowl', async ({ page }) => {
    const contact = page.locator('#contact')
    await expect(contact.locator(':scope > .spn')).toHaveCount(1)
    await expect(contact.locator(':scope > .spn-h')).toHaveCount(1)
    const node = contact.locator('.spn-end')
    await expect(node).toHaveCount(1)
    await expect(node).toHaveAttribute('aria-hidden', 'true')
    await expect(page.locator('.bowl, .cpanel')).toHaveCount(0)
    // the jump lights it (and every line node above it): nothing is left dark
    await page.locator('#top .hcta').getByRole('link', { name: 'Talk to DxT' }).click()
    await expect(page.locator('.spn-n.off, .spn-end.off')).toHaveCount(0)
    // the Systems and Contact segments share one x
    const xs = await page.evaluate(() =>
      ['#systems > .spn', '#contact > .spn'].map((s) => {
        const r = document.querySelector(s)!.getBoundingClientRect()
        return r.left + r.width / 2
      }),
    )
    expect(Math.abs(xs[0] - xs[1])).toBeLessThan(0.6)
  })

  test('phones (below 768): no spine line, the 20px page padding, nodes kept as markers', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    for (const s of ['#systems > .spn', '#systems > .spn-h', '#contact > .spn', '#contact > .spn-h']) {
      await expect(page.locator(s)).toBeHidden()
    }
    const box = await page.locator('#systems .rows').boundingBox()
    expect(box!.x).toBe(20)
    expect(box!.width).toBe(350)
    // each line keeps its node, inline before its heading; the DxT node stands above the Contact heading
    await expect(page.locator('#systems .rhead > .spn-n').first()).toBeVisible()
    await expect(page.locator('#contact > .spn-end')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  })

  test('systems are grouped in one row per business line', async ({ page }) => {
    const systems = page.locator('#systems')
    const rows = systems.locator('.row')
    await expect(rows.first()).toBeVisible()
    expect(await rows.count()).toBeGreaterThanOrEqual(3)
    await expect(systems.getByRole('heading', { level: 3, name: 'DxT Smart Platform' })).toBeVisible()
    await expect(systems.getByRole('heading', { level: 3, name: 'DxT Solutions' })).toBeVisible()
    await expect(systems.getByRole('heading', { level: 3, name: 'DxT Game' })).toBeVisible()
    // one spine on the left (one line, one head light, one node per line); no right rail
    await expect(systems.locator(':scope > .spn')).toHaveCount(1)
    await expect(systems.locator(':scope > .spn-h')).toHaveCount(1)
    expect(await systems.locator('.row .rhead > .spn-n').count()).toBe(await rows.count())
    await expect(systems.locator('.rail, .rh, .rn, .rs-r')).toHaveCount(0)
  })

  test('status unknown never features: the seed lines (TINEDY, ENEOS never checked) have no featured card', async ({ page }) => {
    // the featured card itself is covered end to end in landing-page-featured.spec.ts
    for (const name of ['DxT Smart Platform', 'DxT Solutions']) {
      const row = page.locator('#systems .row', { has: page.getByRole('heading', { level: 3, name }) })
      await expect(row.locator('.sfeat')).toHaveCount(0)
    }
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
    // coming-soon chips link nowhere
    await expect(page.locator('#systems .pul a')).toHaveCount(0)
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
    // the panel is a Popover portalled into #dx-portal (one open at a time)
    const tip = page.locator('#dx-portal .ctip')

    // mouse hover opens it (a click on a hovered chip closes it again, as in the comp)
    await chip.hover()
    await expect(chip).toHaveAttribute('data-on', 'true')
    await expect(tip).toHaveText('Speech & Language Services for enterprise communication')
    await page.keyboard.press('Escape')
    await expect(chip).toHaveAttribute('data-on', 'false')
    await expect(tip).toHaveCount(0)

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
