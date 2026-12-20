import { describe, it, expect } from 'vitest'
import { createMemoryLimiter } from './memory-limit'

describe('createMemoryLimiter', () => {
  it('allows up to the limit per identifier within the window, then refuses', () => {
    const limiter = createMemoryLimiter({ limit: 2, windowMs: 1000 })
    expect(limiter.limit('a', 0)).toBe(true)
    expect(limiter.limit('a', 10)).toBe(true)
    expect(limiter.limit('a', 20)).toBe(false)
    // another identifier has its own count
    expect(limiter.limit('b', 20)).toBe(true)
  })

  it('slides: hits older than the window no longer count', () => {
    const limiter = createMemoryLimiter({ limit: 1, windowMs: 1000 })
    expect(limiter.limit('a', 0)).toBe(true)
    expect(limiter.limit('a', 999)).toBe(false)
    expect(limiter.limit('a', 1001)).toBe(true)
  })

  it('keeps at most maxKeys identifiers, dropping the least recently seen', () => {
    const limiter = createMemoryLimiter({ limit: 1, windowMs: 1000, maxKeys: 2 })
    limiter.limit('a', 0)
    limiter.limit('b', 1)
    limiter.limit('c', 2) // drops 'a'
    expect(limiter.limit('a', 3)).toBe(true)
    expect(limiter.limit('c', 3)).toBe(false)
  })

  it('reset forgets every count', () => {
    const limiter = createMemoryLimiter({ limit: 1, windowMs: 1000 })
    limiter.limit('a', 0)
    limiter.reset()
    expect(limiter.limit('a', 1)).toBe(true)
  })
})
