import type { Ratelimit } from '@upstash/ratelimit'

/**
 * Run a rate-limit check that FAILS OPEN when the Upstash backend is
 * unreachable or misconfigured (e.g. DNS failure, deleted Redis instance,
 * missing env vars).
 *
 * A rate-limiter outage must never take down authentication — otherwise a
 * single dependency failure becomes a full login outage. On any error we log
 * and allow the request through, temporarily losing rate-limit protection
 * until the backend recovers.
 *
 * @param getLimiter - factory for the Ratelimit instance; wrapping the call
 *   (not just `.limit()`) also guards construction errors like missing env vars
 * @param identifier - the rate-limit key (IP address or user id)
 */
export async function safeLimit(
  getLimiter: () => Ratelimit,
  identifier: string,
): Promise<{ success: boolean }> {
  try {
    const { success } = await getLimiter().limit(identifier)
    return { success }
  } catch (error) {
    console.error('[ratelimit] backend unavailable — failing open:', error)
    return { success: true }
  }
}
