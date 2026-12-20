import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'
import { createMemoryLimiter } from './memory-limit'

let _contactRatelimit: Ratelimit | undefined

/** How long the contact action waits for Upstash before using the fallback limiter */
export const CONTACT_RATELIMIT_TIMEOUT_MS = 3000

/**
 * Contact form: 3 messages per 10 minutes per IP.
 *
 * Throws while Upstash is not configured (the same env vars `Redis.fromEnv` reads), so
 * limitWithFallback switches to the in-process limiter at once. Without this, a client with no
 * URL or token fails every command and retries until the timeout, holding each send for
 * CONTACT_RATELIMIT_TIMEOUT_MS before the fallback is used anyway.
 */
export function getContactRatelimit(): Ratelimit {
  if (!_contactRatelimit) {
    const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
    const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
    if (!url || !token) throw new Error('Upstash Redis is not configured (UPSTASH_REDIS_REST_URL / _TOKEN)')
    _contactRatelimit = new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(3, '10 m'),
      prefix: '@upstash/ratelimit:contact',
      // Explicit (the library default is 5s): a slower answer resolves as reason 'timeout', which
      // limitWithFallback counts against the in-process fallback. Must stay above 0: 0 turns the
      // race off, and a hung Redis would then hold the action through every retry.
      timeout: CONTACT_RATELIMIT_TIMEOUT_MS,
    })
  }
  return _contactRatelimit
}

/**
 * Per-instance backstop while Upstash is unavailable: 10 messages per 10 minutes per IP. Looser
 * than the shared limit, because each instance counts alone and an office behind one IP may send
 * a few; it exists to stop a flood of stored rows and admin emails, not to replace the limit.
 */
export const contactFallbackLimiter = createMemoryLimiter({ limit: 10, windowMs: 10 * 60_000 })
