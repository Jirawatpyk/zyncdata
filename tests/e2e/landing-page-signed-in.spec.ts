import { expect } from '@playwright/test'
import { test } from '../support/fixtures/merged-fixtures'

/** Landing page signed in (cached admin session from global setup) */
test.describe('Landing Page (signed in)', () => {
  test.beforeEach(async ({ adminPage }) => {
    await adminPage.goto('/')
  })

  test('header and hero: "Your systems" (to #systems) instead of Sign in; no hero panel or form', async ({ adminPage }) => {
    const nav = adminPage.getByRole('navigation', { name: 'Main' })
    await expect(nav.getByRole('link', { name: 'Your systems' })).toHaveAttribute('href', '#systems')
    await expect(nav.getByRole('link', { name: 'Sign in' })).toHaveCount(0)
    const actions = adminPage.locator('#top .hcta')
    await expect(actions.getByRole('link', { name: 'Your systems' })).toHaveAttribute('href', '#systems')
    await expect(actions.getByRole('link', { name: 'Talk to DxT' })).toHaveAttribute('href', '#contact-h')
    await expect(actions.getByRole('link', { name: 'Sign in' })).toHaveCount(0)
    // the systems open from their cards in #systems; the hero carries no system URL
    await expect(adminPage.locator('#your-systems')).toHaveCount(0)
    await expect(adminPage.locator('#top a[target=_blank]')).toHaveCount(0)
    // no hero form, no signed-out note
    await expect(adminPage.locator('#h-name')).toHaveCount(0)
    await expect(adminPage.locator('#systems .sysnote')).toHaveCount(0)
  })

  test('cards open the real system in a new tab', async ({ adminPage }) => {
    const card = adminPage.locator('#systems').getByRole('link', { name: /^TINEDY, .+\. Open:/ })
    await expect(card).toHaveAttribute('href', 'https://tinedy.zyncdata.app')
    await expect(card).toHaveAttribute('target', '_blank')
    await expect(card).toHaveAttribute('rel', 'noopener noreferrer')
  })

  test('status unknown systems open from their cards; coming soon has no link', async ({ adminPage }) => {
    // Seed: TINEDY and ENEOS were never checked (status unknown), the rest are coming soon
    const systems = adminPage.locator('#systems')
    const card = systems.getByRole('link', { name: /^TINEDY, Status unknown\. Open:/ })
    await expect(card).toHaveAttribute('href', 'https://tinedy.zyncdata.app')
    await expect(card).toHaveAttribute('target', '_blank')
    await expect(systems.getByRole('link', { name: /^SLS,/ })).toHaveCount(0)
    // status unknown never features: TINEDY is a compact card (the featured card signed in is
    // covered in landing-page-featured.spec.ts)
    await expect(card).not.toHaveClass(/\bsfeat\b/)
  })

  test('coming-soon systems are chips only: no link, no system URL', async ({ adminPage }) => {
    const systems = adminPage.locator('#systems')
    await expect(systems.getByRole('button', { name: 'SLS, Coming soon' })).toBeVisible()
    await expect(systems.locator('.pul a')).toHaveCount(0)
    expect(await adminPage.content()).not.toContain('/coming-soon')
  })

  test('the pillar link to a system is shown when signed in', async ({ adminPage }) => {
    await expect(adminPage.locator('#systems a.rlink[href="https://ba-sls.eqho.dev/login"]')).toHaveCount(1)
  })
})

test.describe('Sign-in return target', () => {
  test('a signed-out card link brings the visitor back to that card after sign-in', async ({ page }) => {
    await page.goto('/')
    const card = page.getByRole('link', { name: /^TINEDY, .+\. Sign in to open/ })
    const id = await card.getAttribute('id')
    await card.click()
    await expect(page).toHaveURL(new RegExp(`/auth/login\\?next=%2F%23${id}$`))
    await expect(page.locator('input[type=hidden][name=next]')).toHaveValue(`/#${id}`)
  })
})
