/**
 * Keeps the SQL that writes landing content (seed + redesign migration) in
 * step with the content schemas: every seeded section must parse, carry every
 * new key, and the migration must merge the same copy the schemas default to.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import {
  heroInputSchema,
  systemsInputSchema,
  contactInputSchema,
  footerStoredSchema,
  heroContentSchema,
  pillarsInputSchema,
  systemsContentSchema,
  contactContentSchema,
  footerContentSchema,
  HERO_COPY_DEFAULTS,
  PILLARS_COPY_DEFAULTS,
  SYSTEMS_COPY_DEFAULTS,
  CONTACT_CONTENT_DEFAULTS,
  FOOTER_COPY_DEFAULTS,
} from '@/lib/validations/content'

const SEED_PATH = path.join(process.cwd(), 'supabase/seed.sql')
const MIGRATION_PATH = path.join(process.cwd(), 'supabase/migrations/20261219000001_landing_redesign_content.sql')

/** SQL string literal body → JSON value ('' is an escaped quote) */
function parseSqlJson(literal: string): Record<string, unknown> {
  return JSON.parse(literal.replace(/''/g, "'"))
}

/** All `('section', '{…}'::jsonb, '{…}'::jsonb` tuples in a SQL file */
function readTuples(file: string): Array<{ section: string; first: Record<string, unknown>; second: Record<string, unknown> }> {
  const sql = readFileSync(file, 'utf8')
  const pattern = /'(\w+)',\s*'(\{[\s\S]*?\})'::jsonb,\s*'(\{[\s\S]*?\})'::jsonb/g
  return [...sql.matchAll(pattern)].map(([, section, first, second]) => ({
    section,
    first: parseSqlJson(first),
    second: parseSqlJson(second),
  }))
}

function seedSection(section: string): Record<string, unknown> {
  const tuple = readTuples(SEED_PATH).find((t) => t.section === section)
  if (!tuple) throw new Error(`seed.sql has no ${section} row`)
  return tuple.first
}

const HERO_DESCRIPTION =
  'From DxT Smart Platform & Solutions: see which systems are live, sign in to the ones you use, or send our team a message.'

describe('supabase/seed.sql landing content', () => {
  it('seeds every landing section', () => {
    const sections = readTuples(SEED_PATH).map((t) => t.section)

    expect(sections).toEqual(['hero', 'pillars', 'systems', 'contact', 'footer'])
  })

  it('hero: parses, has the approved statement and description, and stores every new key', () => {
    const raw = seedSection('hero')
    const parsed = heroContentSchema.parse(raw)

    expect(parsed).toEqual(raw)
    expect(parsed.statement).toBe(HERO_COPY_DEFAULTS.statement)
    expect(parsed.description).toBe(HERO_DESCRIPTION)
    expect(parsed).toMatchObject(HERO_COPY_DEFAULTS)
  })

  it('pillars: maps categories by title (AI & Data has none) and stores the section copy', () => {
    const raw = seedSection('pillars')
    // The seed must also pass the write rules (one pillar per category)
    const parsed = pillarsInputSchema.parse(raw)

    expect(parsed).toEqual(raw)
    expect(parsed).toMatchObject(PILLARS_COPY_DEFAULTS)
    expect(parsed.items.map((item) => [item.title, item.category])).toEqual([
      ['DxT Smart Platform', 'dxt_smart_platform'],
      ['DxT Solutions', 'dxt_solutions'],
      ['DxT AI & Data Management', null],
      ['DxT Game', 'dxt_game'],
    ])
  })

  it('systems: has the approved heading and subtitle and every new key', () => {
    const raw = seedSection('systems')

    expect(systemsContentSchema.parse(raw)).toEqual(raw)
    expect(raw).toEqual(SYSTEMS_COPY_DEFAULTS)
  })

  it('contact: equals the contact defaults (placeholders empty)', () => {
    const raw = seedSection('contact')

    expect(contactContentSchema.parse(raw)).toEqual(raw)
    expect(raw).toEqual(CONTACT_CONTENT_DEFAULTS)
  })

  it('footer: stores the new copy and leaves contact_email unset', () => {
    const raw = seedSection('footer')
    const parsed = footerContentSchema.parse(raw)

    expect(raw).not.toHaveProperty('contact_email')
    expect(parsed.contactEmail).toBeUndefined()
    expect(parsed).toMatchObject(FOOTER_COPY_DEFAULTS)
  })

  it('has no [BRACKETED] design placeholders', () => {
    expect(readFileSync(SEED_PATH, 'utf8')).not.toMatch(/\[[A-Z ]+\]/)
  })

  it('every seeded section passes the editor/PATCH input rules (an unchanged Save never fails)', () => {
    expect(heroInputSchema.safeParse(seedSection('hero')).success).toBe(true)
    expect(pillarsInputSchema.safeParse(seedSection('pillars')).success).toBe(true)
    expect(systemsInputSchema.safeParse(seedSection('systems')).success).toBe(true)
    expect(contactInputSchema.safeParse(seedSection('contact')).success).toBe(true)
    expect(footerStoredSchema.safeParse(seedSection('footer')).success).toBe(true)
  })
})

describe('20261219000001_landing_redesign_content.sql', () => {
  const tuples = readTuples(MIGRATION_PATH)
  const patch = (section: string) => tuples.filter((t) => t.section === section).at(-1)

  it('inserts the contact row with the contact defaults', () => {
    const insert = tuples.find((t) => t.section === 'contact')

    expect(insert?.first).toEqual(CONTACT_CONTENT_DEFAULTS)
  })

  it('merges the schema defaults for every section', () => {
    // Keys added after this migration shipped (the hero hub: legend.stale, hub.*; the hero
    // actions: actions.*) are not in it: stored rows without them read as their defaults
    // (heroContentSchema), with no data change. The same for systems.openCta (systemsContentSchema)
    const { statement, hub, actions, ...heroGroups } = HERO_COPY_DEFAULTS
    const { stale, ...legendAtMigration } = heroGroups.legend
    const { heading, subtitle, openCta, ...systemsRest } = SYSTEMS_COPY_DEFAULTS

    expect(openCta).toBeDefined()
    expect(hub).toBeDefined()
    expect(actions).toBeDefined()
    expect(stale).toBeDefined()
    expect(patch('hero')?.first).toEqual({ ...heroGroups, legend: legendAtMigration })
    expect(heroContentSchema.parse({ title: 'T', subtitle: 'S', description: 'D', ...patch('hero')?.first })).toMatchObject(HERO_COPY_DEFAULTS)
    expect(patch('pillars')?.first).toEqual(PILLARS_COPY_DEFAULTS)
    expect(patch('systems')?.first).toEqual(systemsRest)
    expect(patch('contact')?.first).toEqual(CONTACT_CONTENT_DEFAULTS)
    expect(patch('footer')?.first).toEqual(FOOTER_COPY_DEFAULTS)

    // Forced overrides: the approved design copy
    expect(patch('hero')?.second).toEqual({ statement, description: HERO_DESCRIPTION })
    expect(patch('systems')?.second).toEqual({ heading, subtitle })
    expect(patch('pillars')?.second).toEqual({})
    expect(patch('footer')?.second).toEqual({})
  })

  it('merges defaults first so stored values win, and also patches drafts', () => {
    const sql = readFileSync(MIGRATION_PATH, 'utf8')

    expect(sql).toContain('content = p.defaults || l.content || p.overrides')
    expect(sql).toContain('ELSE p.defaults || l.draft_content || p.overrides')
    expect(sql).toContain('ON CONFLICT (section_name) DO NOTHING')
  })

  it('has no [BRACKETED] design placeholders', () => {
    expect(readFileSync(MIGRATION_PATH, 'utf8')).not.toMatch(/\[[A-Z ]+\]/)
  })
})
