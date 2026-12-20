/**
 * Guardrail on the system-URL lock migration: the anon role (publishable key, signed-out visitors)
 * can read every `systems` column except `url`, and the app's signed-out select list is exactly
 * that grant, so neither can drift from the other or from the table.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { PUBLIC_SYSTEM_SELECT_COLUMNS } from '@/lib/systems/queries'

const sql = readFileSync(
  path.join(process.cwd(), 'supabase/migrations/20261220000001_lock_system_urls.sql'),
  'utf8',
)
/** The migration without its comments */
const statements = sql.replace(/--.*$/gm, '')

/** The columns of the `systems` Row type in the generated database types */
function systemsRowColumns(): string[] {
  const types = readFileSync(path.join(process.cwd(), 'src/types/database.ts'), 'utf8')
  const start = types.indexOf('      systems: {\n        Row: {')
  expect(start).toBeGreaterThan(-1)
  const body = types.slice(types.indexOf('Row: {', start) + 'Row: {'.length, types.indexOf('}', start + 30))
  return [...body.matchAll(/^\s*(\w+)\??:/gm)].map((m) => m[1])
}

/** The column list of `GRANT SELECT (...) ON public.systems TO anon` */
function anonGrantColumns(): string[] {
  const m = statements.match(/GRANT SELECT \(([^)]*)\) ON public\.systems TO anon;/)
  expect(m).not.toBeNull()
  return m![1].split(',').map((c) => c.trim()).filter(Boolean)
}

const sorted = (xs: string[]) => [...xs].sort()

describe('lock system URLs migration', () => {
  it('[P0] revokes table-level SELECT from anon', () => {
    expect(statements).toMatch(/REVOKE SELECT ON public\.systems FROM anon;/)
  })

  it('[P0] never grants url to anon, and grants no table-level SELECT back', () => {
    expect(anonGrantColumns()).not.toContain('url')
    // Apart from the column grant, no other GRANT reaches anon on systems
    const otherStatements = statements.replace(/GRANT SELECT \([^)]*\) ON public\.systems TO anon;/, '')
    expect(otherStatements).not.toMatch(/GRANT[^;]*\bsystems\b[^;]*\banon\b/i)
  })

  it('[P0] grants anon every other column of systems (as in src/types/database.ts)', () => {
    const expected = systemsRowColumns().filter((c) => c !== 'url')
    expect(expected.length).toBeGreaterThan(10)
    expect(sorted(anonGrantColumns())).toEqual(sorted(expected))
  })

  it('[P0] the signed-out select list is exactly the anon grant (no url, no wildcard)', () => {
    const selected = PUBLIC_SYSTEM_SELECT_COLUMNS.split(',').map((c) => c.trim())
    expect(selected).not.toContain('url')
    expect(selected).not.toContain('*')
    expect(sorted(selected)).toEqual(sorted(anonGrantColumns()))
  })

  it('keeps the RLS policies (drops or alters none) and tells the reader to push after the deploy', () => {
    expect(statements).not.toMatch(/POLICY/i)
    expect(statements).not.toMatch(/DISABLE ROW LEVEL SECURITY/i)
    expect(sql).toMatch(/push this ONLY AFTER the application code from this branch is\s*\n--\s*deployed/)
  })
})
