import { describe, it, expect, vi, afterEach } from 'vitest'
import type { Ratelimit } from '@upstash/ratelimit'
import { limitWithFallback, safeLimit } from './safe-limit'
import { createMemoryLimiter } from './memory-limit'

function fakeLimiter(impl: () => Promise<{ success: boolean; reason?: string }>): () => Ratelimit {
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

describe('limitWithFallback', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('uses the shared limiter while it works, without touching the fallback', async () => {
    const fallback = createMemoryLimiter({ limit: 0, windowMs: 1000 })
    const result = await limitWithFallback(fakeLimiter(() => Promise.resolve({ success: true })), 'ip-1', fallback)
    expect(result).toEqual({ success: true })
  })

  it('counts against the in-process fallback when the backend fails (not fail-open)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fallback = createMemoryLimiter({ limit: 1, windowMs: 60_000 })
    const down = fakeLimiter(() => Promise.reject(new Error('ENOTFOUND')))
    expect(await limitWithFallback(down, 'ip-1', fallback)).toEqual({ success: true })
    expect(await limitWithFallback(down, 'ip-1', fallback)).toEqual({ success: false })
  })

  it('treats a resolved timeout (Upstash slow or hung) as the backend being down', async () => {
    // Ratelimit.limit() races Redis against its timeout and resolves { success: true,
    // reason: 'timeout' } when the timeout wins; that must not let the message through.
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fallback = createMemoryLimiter({ limit: 0, windowMs: 60_000 })
    const slow = fakeLimiter(() => Promise.resolve({ success: true, reason: 'timeout' }))
    expect(await limitWithFallback(slow, 'ip-1', fallback)).toEqual({ success: false })
    expect(console.error).toHaveBeenCalled()
  })

  it('counts timeouts against the fallback like errors (allowed until its limit)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fallback = createMemoryLimiter({ limit: 1, windowMs: 60_000 })
    const slow = fakeLimiter(() => Promise.resolve({ success: true, reason: 'timeout' }))
    expect(await limitWithFallback(slow, 'ip-1', fallback)).toEqual({ success: true })
    expect(await limitWithFallback(slow, 'ip-1', fallback)).toEqual({ success: false })
  })

  it('keeps a real answer with another reason (e.g. cacheBlock) as is', async () => {
    const fallback = createMemoryLimiter({ limit: 0, windowMs: 60_000 })
    const blocked = fakeLimiter(() => Promise.resolve({ success: false, reason: 'cacheBlock' }))
    expect(await limitWithFallback(blocked, 'ip-1', fallback)).toEqual({ success: false })
    const ok = fakeLimiter(() => Promise.resolve({ success: true }))
    expect(await limitWithFallback(ok, 'ip-1', fallback)).toEqual({ success: true })
  })

  it('also covers a limiter that cannot be constructed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fallback = createMemoryLimiter({ limit: 0, windowMs: 60_000 })
    const broken = () => {
      throw new Error('Missing UPSTASH_REDIS_REST_URL')
    }
    expect(await limitWithFallback(broken, 'ip-1', fallback)).toEqual({ success: false })
  })
})
