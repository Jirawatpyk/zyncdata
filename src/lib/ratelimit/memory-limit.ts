/**
 * A small in-process sliding-window limiter. It is a backstop for when the shared (Upstash)
 * limiter is unavailable: each server instance counts on its own, so it only bounds a flood
 * per instance, never replaces the shared limit.
 */
export interface MemoryLimiter {
  /** Count one hit for `identifier`; false when it is already at the limit */
  limit(identifier: string, now?: number): boolean
  /** Forget every count (tests) */
  reset(): void
}

export function createMemoryLimiter({
  limit,
  windowMs,
  maxKeys = 10_000,
}: {
  limit: number
  windowMs: number
  /** Most identifiers kept; the least recently seen one is dropped first */
  maxKeys?: number
}): MemoryLimiter {
  const hits = new Map<string, number[]>()
  return {
    limit(identifier, now = Date.now()) {
      const recent = (hits.get(identifier) ?? []).filter((t) => t > now - windowMs)
      const allowed = recent.length < limit
      if (allowed) recent.push(now)
      // Re-insert so Map order is least recently seen first
      hits.delete(identifier)
      hits.set(identifier, recent)
      if (hits.size > maxKeys) {
        const oldest = hits.keys().next().value
        if (oldest !== undefined) hits.delete(oldest)
      }
      return allowed
    },
    reset() {
      hits.clear()
    },
  }
}
