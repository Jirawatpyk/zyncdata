import 'server-only'
import { cache } from 'react'
import { getEnabledSystems } from '@/lib/systems/queries'
import type { System } from '@/lib/validations/system'
import { systemUrlKeys } from './pillar-links'

/** A system's status on the landing page; null = status unknown (never checked, or a value we do not show) */
export type LandingStatus = 'online' | 'offline' | 'coming_soon' | null

/**
 * One enabled system as the landing page may see it.
 *
 * `url` is the one place the landing's URL rule lives:
 * - signed out: the key is absent (never `undefined`), so no system URL can reach the HTML,
 *   the RSC payload or a client island's props;
 * - signed in: the real URL, except coming-soon systems, which never carry theirs and link to
 *   `/coming-soon?system=<name>` instead.
 */
export interface LandingSystem {
  id: string
  name: string
  description: string | null
  status: LandingStatus
  lastCheckedAt: string | null
  logoUrl: string | null
  category: string | null
  url?: string
}

/** The statuses the landing shows; anything else reads as unknown */
export function toLandingStatus(status: string | null): LandingStatus {
  return status === 'online' || status === 'offline' || status === 'coming_soon' ? status : null
}

/** Where a signed-in visitor goes for a coming-soon system */
export function comingSoonHref(name: string): string {
  return `/coming-soon?system=${encodeURIComponent(name)}`
}

/**
 * Map enabled systems (already in display order) to landing systems. Pure: the URL rule is
 * unit-tested here, and every landing section (hero, systems rows) goes through it.
 */
export function toLandingSystems(systems: readonly System[], isAuthenticated: boolean): LandingSystem[] {
  return systems.map((s) => {
    const status = toLandingStatus(s.status)
    const item: LandingSystem = {
      id: s.id,
      name: s.name,
      description: s.description,
      status,
      lastCheckedAt: s.lastCheckedAt,
      logoUrl: s.logoUrl,
      category: s.category,
    }
    if (isAuthenticated) item.url = status === 'coming_soon' ? comingSoonHref(s.name) : s.url
    return item
  })
}

/** One read of the enabled systems per request, shared by every landing section */
const readEnabledSystems = cache(getEnabledSystems)

/**
 * Enabled systems for the landing page, in display order (`display_order`, as the admin sets it).
 * Signed-out visitors get no `url` key at all; see {@link LandingSystem}.
 */
export async function getLandingSystems({ isAuthenticated }: { isAuthenticated: boolean }): Promise<LandingSystem[]> {
  return toLandingSystems(await readEnabledSystems(), isAuthenticated)
}

/**
 * The normalised URLs of every enabled system (coming soon included), for hiding pillar links
 * that point at a system from signed-out visitors. Server-only, never passed to a component:
 * the page uses it to drop those links before rendering.
 */
export async function getEnabledSystemUrlKeys(): Promise<Set<string>> {
  return systemUrlKeys((await readEnabledSystems()).map((s) => s.url))
}
