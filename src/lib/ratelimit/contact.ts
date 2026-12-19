import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'

let _contactRatelimit: Ratelimit | undefined

/** Contact form: 3 messages per 10 minutes per IP */
export function getContactRatelimit(): Ratelimit {
  if (!_contactRatelimit) {
    _contactRatelimit = new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(3, '10 m'),
      prefix: '@upstash/ratelimit:contact',
    })
  }
  return _contactRatelimit
}
