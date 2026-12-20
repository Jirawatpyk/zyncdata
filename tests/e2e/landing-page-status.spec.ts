import { test, expect } from '@playwright/test'

/**
 * Status on the landing page: every state has its own words and mark, never colour alone.
 * Seed: TINEDY and ENEOS have a NULL status (never checked), the rest are coming soon.
 */
test.describe('Landing Page Status Indicators', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/')
    await page.locator('#systems :is(a.scd, .ps, button.chip)').first().waitFor()
  })

  test('cards show their status in words, with a mark', async ({ page }) => {
    const card = page.locator('#systems a.scd', { hasText: 'TINEDY' })
    await expect(card.locator('.pst')).toHaveText('Status unknown')
    await expect(card.locator('.pdot.d-unk')).toHaveCount(1)
  })

  test('the status is part of each card link name', async ({ page }) => {
    await expect(page.getByRole('link', { name: /^TINEDY, Status unknown\./ })).toBeVisible()
  })

  test('coming-soon systems are pipeline chips, not cards', async ({ page }) => {
    const chips = page.locator('#systems button.chip')
    expect(await chips.count()).toBeGreaterThanOrEqual(1)
    await expect(page.locator('#systems').getByRole('button', { name: 'VOCA, Coming soon' })).toBeVisible()
    await expect(page.locator('#systems a.scd', { hasText: 'VOCA' })).toHaveCount(0)
    await expect(page.locator('#systems .plbl').first()).toHaveText('In the pipeline')
  })

  test('each business line has a meta line with its counts', async ({ page }) => {
    const game = page.locator('#systems .row', { has: page.getByRole('heading', { name: 'DxT Game' }) })
    await expect(game.locator('.rmeta')).toHaveText(/systems?, all coming soon/)
  })

  // Words, not exact counts: admin e2e specs create and delete systems in the same database
  test('the hero legend counts each status, with no total', async ({ page }) => {
    const leg = page.locator('.hleg')
    await expect(leg).not.toContainText('systems:')
    await expect(leg).toContainText(/\d+ status unknown/)
    await expect(leg).toContainText(/\d+ coming soon/)
    // none online in the seed, so no group leads; landing-page-featured.spec.ts adds an online
    // system while it runs (in parallel), so at most the online group can lead
    expect(await leg.locator('.lg-lead').count()).toBeLessThanOrEqual(1)
  })
})
