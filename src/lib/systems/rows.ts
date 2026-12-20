/**
 * The Systems section's rows (comp `lines`): one per business line (pillar), in CMS order, then a
 * catch-all row for the rest. Pure, so the grouping rule is unit-tested on its own.
 *
 * Grouping: a system belongs to the pillar whose `category` equals its own. Systems whose category
 * is null, 'other', or linked to no pillar go to the final catch-all row (pillars.otherHeading),
 * which is left out when empty. The pillars schema keeps each category on at most one pillar, so
 * no system appears twice and none is dropped.
 */
import type { PillarItem, SystemsContent } from '@/lib/validations/content'
import type { LandingStatus } from '@/lib/systems/landing'
import { fillTemplate } from '@/lib/content/fill-template'

/** What a row needs to know about a system */
export interface RowSystem {
  status: LandingStatus
  category: string | null
}

export interface SystemsRow<S extends RowSystem> {
  /** The pillar heading this row, or null for the catch-all row */
  pillar: PillarItem | null
  /** Row title: the pillar's title, or pillars.otherHeading */
  title: string
  /** Live, offline and unknown systems (cards): online first, then offline, then unknown */
  cards: S[]
  /** Coming-soon systems (pipeline chips), in display order */
  soon: S[]
  /** Every system in the row */
  total: number
  /**
   * A business line with no system category (pillar.category null): it can hold no systems, so it
   * renders with no systems slot and no empty state (its photo stands in that column)
   */
  businessLine: boolean
}

/** Card order within a row (comp ORDER): online, offline, unknown */
const ORDER: Record<string, number> = { online: 0, offline: 1, unknown: 2 }
const rank = (s: RowSystem) => ORDER[s.status ?? 'unknown'] ?? 2

function splitRow<S extends RowSystem>(pillar: PillarItem | null, title: string, systems: S[]): SystemsRow<S> {
  const cards = systems
    .filter((s) => s.status !== 'coming_soon')
    .map((s, i) => [s, i] as const)
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]) // stable: display order within a status
    .map(([s]) => s)
  return {
    pillar,
    title,
    cards,
    soon: systems.filter((s) => s.status === 'coming_soon'),
    total: systems.length,
    businessLine: pillar !== null && pillar.category === null,
  }
}

/** Group systems (in display order) into pillar rows plus a catch-all row */
export function groupSystemRows<S extends RowSystem>(
  pillars: readonly PillarItem[],
  systems: readonly S[],
  otherHeading: string,
): SystemsRow<S>[] {
  const mapped = new Set<string>()
  for (const p of pillars) if (p.category) mapped.add(p.category)
  const rows = pillars.map((p) =>
    splitRow(
      p,
      p.title,
      p.category === null ? [] : systems.filter((s) => s.category === p.category),
    ),
  )
  const rest = systems.filter((s) => !s.category || !mapped.has(s.category))
  if (rest.length > 0) rows.push(splitRow(null, otherHeading, rest))
  return rows
}

/** A row's meta line (comp catMetaTotal + count.*, or catMetaNone): '5 systems, 1 online' */
export function rowMeta(row: SystemsRow<RowSystem>, copy: SystemsContent['status']): string {
  if (row.total === 0) return ''
  const systems = row.total === 1 ? copy.one : copy.many
  if (row.cards.length === 0) return fillTemplate(copy.catMetaNone, { n: row.total, systems })
  const count = (status: LandingStatus) => row.cards.filter((s) => s.status === status).length
  const parts = [fillTemplate(copy.catMetaTotal, { n: row.total, systems })]
  const on = count('online')
  const off = count('offline')
  const unk = count(null)
  if (on > 0) parts.push(fillTemplate(copy.count.online, { n: on }))
  if (off > 0) parts.push(fillTemplate(copy.count.offline, { n: off }))
  if (unk > 0) parts.push(fillTemplate(copy.count.unknown, { n: unk }))
  return parts.join(', ')
}

/** ASCII slug for row ids (comp `slug`); falls back to the row's position for non-Latin titles */
export function rowSlug(title: string, index: number): string {
  const s = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  return s || String(index + 1)
}

/**
 * One unique slug per row, for the `sys-<slug>` / `pl-<slug>` ids. Two titles can slug the same
 * (identical titles, mixed-script titles, a pillar named like pillars.otherHeading): the first
 * keeps the plain slug, later ones get `-<row number>` (then `-<row number>-2`, …) until unused.
 */
export function rowSlugs(rows: readonly { title: string }[]): string[] {
  const used = new Set<string>()
  return rows.map((r, i) => {
    const base = rowSlug(r.title, i)
    let slug = base
    for (let n = 1; used.has(slug); n++) slug = n === 1 ? `${base}-${i + 1}` : `${base}-${i + 1}-${n}`
    used.add(slug)
    return slug
  })
}

/** A pillar link's text: its linkLabel, else pillars.visit with the URL's domain */
export function pillarLinkText(url: string, linkLabel: string, visit: string): string {
  if (linkLabel.trim()) return linkLabel
  const domain = url.replace(/^https?:\/\/(www\.)?/i, '').replace(/[/?#].*$/, '')
  return fillTemplate(visit, { domain })
}

/**
 * A row's showcase split (SHOWCASE-PLAN §3.1): the first card features only when its status is
 * exactly 'online' (cards are online first, then display order, so it is the line's first online
 * system as the admin orders them). Unknown (null) or offline never features. `rest` keeps the
 * remaining cards in order.
 */
export function splitFeatured<S extends RowSystem>(cards: readonly S[]): { featured: S | null; rest: S[] } {
  const first = cards[0]
  if (first?.status === 'online') return { featured: first, rest: cards.slice(1) }
  return { featured: null, rest: cards.slice() }
}
