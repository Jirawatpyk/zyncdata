import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const { MockRatelimit, mockSlidingWindow, mockFromEnv } = vi.hoisted(() => {
  const mockSlidingWindow = vi.fn(() => 'sliding-window-config')
  const MockRatelimit = Object.assign(vi.fn(), { slidingWindow: mockSlidingWindow })
  const mockFromEnv = vi.fn(() => ({}))
  return { MockRatelimit, mockSlidingWindow, mockFromEnv }
})

vi.mock('@upstash/redis', () => ({
  Redis: { fromEnv: mockFromEnv },
}))

vi.mock('@upstash/ratelimit', () => ({
  Ratelimit: MockRatelimit,
}))

import { CONTACT_RATELIMIT_TIMEOUT_MS, getContactRatelimit } from './contact'

describe('getContactRatelimit', () => {
  beforeEach(() => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://upstash.example')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'test-token')
  })
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('should create a Ratelimit instance with correct config', () => {
    getContactRatelimit()

    expect(mockFromEnv).toHaveBeenCalled()
    expect(mockSlidingWindow).toHaveBeenCalledWith(3, '10 m')
    expect(MockRatelimit).toHaveBeenCalledWith({
      redis: expect.any(Object),
      limiter: 'sliding-window-config',
      prefix: '@upstash/ratelimit:contact',
      timeout: CONTACT_RATELIMIT_TIMEOUT_MS,
    })
  })

  it('sets an explicit, positive timeout (0 would turn the timeout race off)', () => {
    expect(CONTACT_RATELIMIT_TIMEOUT_MS).toBeGreaterThan(0)
    expect(CONTACT_RATELIMIT_TIMEOUT_MS).toBeLessThan(5000)
  })

  it('should use contact-specific prefix', () => {
    expect(MockRatelimit).toHaveBeenCalledWith(
      expect.objectContaining({
        prefix: '@upstash/ratelimit:contact',
      }),
    )
  })

  it('should reuse the same instance on later calls', () => {
    const first = getContactRatelimit()
    const second = getContactRatelimit()

    expect(first).toBe(second)
    expect(MockRatelimit).toHaveBeenCalledTimes(1)
  })

  it('throws (so the caller uses its fallback at once) while Upstash is not configured', () => {
    vi.resetModules()
    return import('./contact').then(({ getContactRatelimit: fresh }) => {
      MockRatelimit.mockClear()
      vi.stubEnv('UPSTASH_REDIS_REST_URL', '')
      vi.stubEnv('KV_REST_API_URL', '')
      expect(() => fresh()).toThrow(/not configured/)
      vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://upstash.example')
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '')
      vi.stubEnv('KV_REST_API_TOKEN', '')
      expect(() => fresh()).toThrow(/not configured/)
      expect(MockRatelimit).not.toHaveBeenCalled()
    })
  })
})
