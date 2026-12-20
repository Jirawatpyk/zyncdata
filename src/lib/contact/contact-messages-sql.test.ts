/**
 * Guardrail on the contact_messages hardening migration: visitor PII is readable and editable
 * only by an admin whose sign-in finished MFA (aal2), and the stored request metadata is capped
 * at the lengths the Server Action uses.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const sql = readFileSync(
  path.join(process.cwd(), 'supabase/migrations/20261219000003_harden_contact_messages.sql'),
  'utf8',
)

/** The body of `CREATE POLICY "<name>" ... ;` */
function policy(name: string): string {
  const start = sql.indexOf(`CREATE POLICY "${name}"`)
  expect(start).toBeGreaterThan(-1)
  return sql.slice(start, sql.indexOf(';', start))
}

describe('contact_messages hardening migration', () => {
  it.each(['Admins can read contact messages', 'Admins can update contact messages'])(
    '%s: replaced, and requires both an admin role and aal2',
    (name) => {
      expect(sql).toContain(`DROP POLICY IF EXISTS "${name}" ON contact_messages`)
      const body = policy(name)
      expect(body).toMatch(/'admin', 'super_admin'/)
      // USING (and WITH CHECK, for the update) each carry the aal2 term
      const aalTerms = body.match(/auth\.jwt\(\) ->> 'aal'\) = 'aal2'/g) ?? []
      expect(aalTerms.length).toBe(name.includes('update') ? 2 : 1)
    },
  )

  it('caps ip_address at 64 and user_agent at 512 characters', () => {
    expect(sql).toMatch(/CHECK \(ip_address IS NULL OR char_length\(ip_address\) <= 64\)/)
    expect(sql).toMatch(/CHECK \(user_agent IS NULL OR char_length\(user_agent\) <= 512\)/)
  })

  it('revokes every anon privilege', () => {
    expect(sql).toMatch(/REVOKE ALL ON contact_messages FROM anon;/)
  })
})
