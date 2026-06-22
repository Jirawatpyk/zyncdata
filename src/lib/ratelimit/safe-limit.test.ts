import { describe, it, expect, vi, afterEach } from 'vitest'
import type { Ratelimit } from '@upstash/ratelimit'
import { safeLimit } from './safe-limit'

function fakeLimiter(impl: () => Promise<{ success: boolean }>): () => Ratelimit {
  return () => ({ limit: impl }) as unknown as Ratelimit
}

describe('safeLimit', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns success: true when the limiter allows the request', async () => {
    const result = await safeLimit(fakeLimiter(() => Promise.resolve({ success: true })), 'ip-1')
    expect(result).toEqual({ success: true })
  })

  it('returns success: false when the limiter blocks the request', async () => {
    const result = await safeLimit(fakeLimiter(() => Promise.resolve({ success: false })), 'ip-1')
    expect(result).toEqual({ success: false })
  })

  it('fails open (success: true) when the limiter call rejects (backend unreachable)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const result = await safeLimit(
      fakeLimiter(() => Promise.reject(new Error('getaddrinfo ENOTFOUND upstash'))),
      'ip-1',
    )
    expect(result).toEqual({ success: true })
    expect(console.error).toHaveBeenCalled()
  })

  it('fails open (success: true) when constructing the limiter throws (e.g. missing env)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const getLimiter = () => {
      throw new Error('Missing Upstash env vars')
    }
    const result = await safeLimit(getLimiter as unknown as () => Ratelimit, 'ip-1')
    expect(result).toEqual({ success: true })
    expect(console.error).toHaveBeenCalled()
  })
})
