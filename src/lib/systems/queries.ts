import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { publicSystemSchema, systemSchema, type PublicSystem, type System } from '@/lib/validations/system'
import { toCamelCase } from '@/lib/utils/transform'
import { z } from 'zod'

export const SYSTEM_SELECT_COLUMNS =
  'id, name, url, logo_url, description, status, response_time, display_order, enabled, created_at, updated_at, deleted_at, last_checked_at, category, consecutive_failures, check_interval, timeout_threshold, failure_threshold'

/**
 * Every `systems` column except `url`: exactly what the `anon` role may SELECT since migration
 * 20261220000001_lock_system_urls (a guardrail test keeps the two in step). Any read that can run
 * without a signed-in user (the signed-out landing, /coming-soon) selects these, never `url` or `*`:
 * once the migration is pushed, PostgREST refuses a query naming a column anon cannot read.
 */
export const PUBLIC_SYSTEM_SELECT_COLUMNS =
  'id, name, logo_url, description, status, response_time, display_order, enabled, created_at, updated_at, deleted_at, last_checked_at, category, consecutive_failures, check_interval, timeout_threshold, failure_threshold'

/**
 * One enabled system by name, without its URL. Used by the public /coming-soon page, which runs
 * signed out (the anon role cannot read `url`).
 */
export async function getSystemByName(name: string): Promise<PublicSystem | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('systems')
    .select(PUBLIC_SYSTEM_SELECT_COLUMNS)
    .eq('name', name)
    .eq('enabled', true)
    .is('deleted_at', null)
    .maybeSingle()

  if (error) throw error
  if (!data) return null

  return publicSystemSchema.parse(toCamelCase<PublicSystem>(data))
}

/**
 * Enabled systems in display order, without their URLs: the read for signed-out visitors (anon
 * role). Signed-in readers use {@link getEnabledSystems}.
 */
export async function getEnabledPublicSystems(): Promise<PublicSystem[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('systems')
    .select(PUBLIC_SYSTEM_SELECT_COLUMNS)
    .eq('enabled', true)
    .is('deleted_at', null)
    .order('display_order', { ascending: true })

  if (error) throw error

  return z.array(publicSystemSchema).parse(data.map((s) => toCamelCase<PublicSystem>(s)))
}

/**
 * The URLs of every enabled system, read with the service role. Server-only and never rendered:
 * the signed-out landing needs them to hide pillar links that point at a system, and the anon
 * role cannot read `url`.
 */
export async function getEnabledSystemUrlsAsService(): Promise<string[]> {
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('systems')
    .select('url')
    .eq('enabled', true)
    .is('deleted_at', null)

  if (error) throw error

  return z.array(z.object({ url: z.string() })).parse(data).map((row) => row.url)
}

/** Enabled systems with their URLs: signed-in (authenticated role) and admin readers only */
export async function getEnabledSystems(): Promise<System[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('systems')
    .select(SYSTEM_SELECT_COLUMNS)
    .eq('enabled', true)
    .is('deleted_at', null)
    .order('display_order', { ascending: true })

  if (error) throw error

  return z.array(systemSchema).parse(data.map((s) => toCamelCase<System>(s)))
}

/**
 * Get all systems (for admin panel) - includes disabled systems.
 * Ordered by display_order for consistent list rendering.
 */
export async function getSystems(): Promise<System[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('systems')
    .select(SYSTEM_SELECT_COLUMNS)
    .order('display_order', { ascending: true })

  if (error) throw error

  return z.array(systemSchema).parse(data.map((s) => toCamelCase<System>(s)))
}
