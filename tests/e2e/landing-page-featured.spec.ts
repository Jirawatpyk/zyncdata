import { expect, type Page } from '@playwright/test'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import * as path from 'path'
import { config as loadEnv } from 'dotenv'
import { test } from '../support/fixtures/merged-fixtures'

loadEnv({ path: path.join(__dirname, '../../.env.local') })

/**
 * The featured card end to end. The seed has no online system, so these tests add one: an online,
 * enabled system with no category, which lands alone in the catch-all row ('Other') and is that
 * row's featured card. TINEDY and ENEOS are untouched (landing-page-status expects them unknown).
 *
 * Local Supabase only: the service-role insert must never reach a cloud project, so the whole
 * describe is skipped unless NEXT_PUBLIC_SUPABASE_URL is localhost / 127.0.0.1. The name starts with
 * 'E2E Test' so global-teardown removes it even if afterAll never runs.
 */
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(SUPABASE_URL)

const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`
const NAME = `E2E Test Featured ${stamp}`
const HOST = `featured-${stamp}.e2e.example.com`
const SYS_URL = `https://${HOST}`

/** The featured card for the test system (the landing renders it on every request in dev) */
async function featuredCard(page: Page) {
  const card = page.locator('#systems a.sfeat', { hasText: NAME })
  // `/` has `revalidate = 60` and this insert bypasses revalidatePath: reload until it shows
  await expect(async () => {
    await page.goto('/')
    await expect(card).toHaveCount(1, { timeout: 2_000 })
  }).toPass({ timeout: 75_000, intervals: [1_000, 5_000, 10_000] })
  return card
}

test.describe('Landing Page featured card', () => {
  test.describe.configure({ mode: 'serial' })
  test.skip(!LOCAL || !SERVICE_ROLE_KEY, 'needs local Supabase and SUPABASE_SERVICE_ROLE_KEY (never cloud)')

  let db: SupabaseClient
  let id: string | null = null

  test.beforeAll(async () => {
    // never write anywhere but a local stack, whatever the skip above does to hooks
    if (!LOCAL || !SERVICE_ROLE_KEY) return
    db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data, error } = await db
      .from('systems')
      .insert({
        name: NAME,
        url: SYS_URL,
        description: 'E2E featured card probe',
        status: 'online',
        enabled: true,
        category: null,
        display_order: 9000,
        last_checked_at: new Date().toISOString(),
      })
      .select('id')
      .single()
    if (error) throw new Error(`insert failed: ${error.message}`)
    id = data.id
  })

  test.afterAll(async () => {
    if (id && LOCAL) await db.from('systems').delete().eq('id', id)
  })

  test('signed out: the featured card is a sign-in link and the page never carries its URL', async ({ page }) => {
    const card = await featuredCard(page)
    await expect(card).toHaveAttribute('href', /^\/auth\/login\?next=%2F%23sy-[0-9a-f-]+$/)
    await expect(card).not.toHaveAttribute('target', '_blank')
    const html = await page.content()
    expect(html).toContain(NAME)
    expect(html).not.toContain(HOST)
    // nor the RSC payload of a client navigation: the flight payload that does carry the system
    const rsc = await page.request.get('/', { headers: { RSC: '1' } })
    expect(rsc.status()).toBe(200)
    expect(rsc.headers()['content-type']).toContain('text/x-component')
    const payload = await rsc.text()
    expect(payload).toContain(NAME)
    expect(payload).not.toContain(HOST)
  })

  test('signed in (aal2): the featured card opens the system in a new tab with the open action', async ({ adminPage }) => {
    const card = await featuredCard(adminPage)
    await expect(card).toHaveAttribute('href', SYS_URL)
    await expect(card).toHaveAttribute('target', '_blank')
    await expect(card).toHaveAttribute('rel', 'noopener noreferrer')
    // seed systems.openCta
    await expect(card.locator('.fcta')).toHaveText('Open')
  })
})
