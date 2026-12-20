import type { Ratelimit } from '@upstash/ratelimit'
import type { MemoryLimiter } from './memory-limit'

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

/**
 * Like {@link safeLimit}, but when the Upstash backend is unavailable it falls back to an
 * in-process limiter instead of allowing everything. For anonymous endpoints that write and send
 * email (the contact form), where failing fully open would let a flood through.
 *
 * "Unavailable" covers both a thrown error (construction or request failure) and a slow or hung
 * backend: `Ratelimit.limit()` races each request against its `timeout` and, when the timeout
 * wins, RESOLVES `{ success: true, reason: 'timeout' }` instead of throwing. That answer counts
 * nothing, so it is treated as the backend being down.
 */
export async function limitWithFallback(
  getLimiter: () => Ratelimit,
  identifier: string,
  fallback: MemoryLimiter,
): Promise<{ success: boolean }> {
  try {
    const response = await getLimiter().limit(identifier)
    if (response.reason === 'timeout') {
      console.error('[ratelimit] backend timed out — using the in-process fallback')
      return { success: fallback.limit(identifier) }
    }
    return { success: response.success }
  } catch (error) {
    console.error('[ratelimit] backend unavailable — using the in-process fallback:', error)
    return { success: fallback.limit(identifier) }
  }
}
