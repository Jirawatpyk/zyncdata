import 'server-only'
import { cache } from 'react'
import { getEnabledPublicSystems, getEnabledSystems, getEnabledSystemUrlsAsService } from '@/lib/systems/queries'
import type { PublicSystem } from '@/lib/validations/system'
import { systemUrlKeys } from './pillar-links'

/** A system's status on the landing page; null = status unknown (never checked, or a value we do not show) */
export type LandingStatus = 'online' | 'offline' | 'coming_soon' | null

/**
 * One enabled system as the landing page may see it.
 *
 * `url` is the one place the landing's URL rule lives:
 * - signed out: the key is absent (never `undefined`), so no system URL can reach the HTML,
 *   the RSC payload or a client island's props;
 * - signed in: the real URL, except coming-soon systems, which never carry one (the landing shows
 *   them as pipeline chips, which link nowhere).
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

/**
 * Map enabled systems (already in display order) to landing systems. Pure: the URL rule is
 * unit-tested here, and every landing section (hero, systems rows) goes through it.
 */
export function toLandingSystems(
  systems: readonly (PublicSystem & { url?: string })[],
  isAuthenticated: boolean,
): LandingSystem[] {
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
    if (isAuthenticated && status !== 'coming_soon' && s.url) item.url = s.url
    return item
  })
}

/**
 * One read of the enabled systems per request, shared by every landing section. Signed out, the
 * read names no `url` column at all (the anon role cannot SELECT it since migration
 * 20261220000001_lock_system_urls); signed in, it reads the URLs as the authenticated user.
 */
const readEnabledPublicSystems = cache(getEnabledPublicSystems)
const readEnabledSystems = cache(getEnabledSystems)

/**
 * Enabled systems for the landing page, in display order (`display_order`, as the admin sets it).
 * Signed-out visitors get no `url` key at all; see {@link LandingSystem}.
 */
export async function getLandingSystems({ isAuthenticated }: { isAuthenticated: boolean }): Promise<LandingSystem[]> {
  const systems = isAuthenticated ? await readEnabledSystems() : await readEnabledPublicSystems()
  return toLandingSystems(systems, isAuthenticated)
}

/**
 * The normalised URLs of every enabled system (coming soon included), for hiding pillar links
 * that point at a system from signed-out visitors. Read with the service role (anon cannot read
 * `url`); server-only, never passed to a component: the page uses it to drop those links before
 * rendering.
 *
 * Fails closed: when the read fails it returns null, which makes hideSystemPillarLinks drop every
 * pillar link, so a signed-out page never shows a link it could not check.
 */
export async function getEnabledSystemUrlKeys(): Promise<Set<string> | null> {
  try {
    return systemUrlKeys(await getEnabledSystemUrlsAsService())
  } catch (error) {
    console.error('[landing] could not read system URLs; hiding every pillar link:', error)
    return null
  }
}
