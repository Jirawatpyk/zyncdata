import { describe, it, expect, vi } from 'vitest'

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

import { getContactRatelimit } from './contact'

describe('getContactRatelimit', () => {
  it('should create a Ratelimit instance with correct config', () => {
    getContactRatelimit()

    expect(mockFromEnv).toHaveBeenCalled()
    expect(mockSlidingWindow).toHaveBeenCalledWith(3, '10 m')
    expect(MockRatelimit).toHaveBeenCalledWith({
      redis: expect.any(Object),
      limiter: 'sliding-window-config',
      prefix: '@upstash/ratelimit:contact',
    })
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
})
