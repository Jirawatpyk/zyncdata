import { describe, it, expect, vi } from 'vitest'

// React.cache() only memoises inside a React Server Components render; in Vitest it is a
// pass-through. Stand in a per-module memoiser to check getCurrentUser is wrapped in it,
// i.e. the public layout and page share one auth call per request.
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    cache: <T extends (...args: never[]) => unknown>(fn: T) => {
      let result: ReturnType<T> | undefined
      let called = false
      return ((...args: Parameters<T>) => {
        if (!called) {
          called = true
          result = fn(...args) as ReturnType<T>
        }
        return result
      }) as T
    },
  }
})

const mockGetUser = vi.fn()
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(() => Promise.resolve({ auth: { getUser: mockGetUser } })),
}))

describe('getCurrentUser (React.cache)', () => {
  it('calls supabase.auth.getUser once for repeated calls in one request', async () => {
    const user = { id: 'u1', app_metadata: { role: 'admin' } }
    mockGetUser.mockResolvedValue({ data: { user }, error: null })
    const { getCurrentUser } = await import('./queries')

    const [a, b] = await Promise.all([getCurrentUser(), getCurrentUser()])
    expect(a).toEqual(user)
    expect(b).toBe(a)
    expect(mockGetUser).toHaveBeenCalledTimes(1)
  })
})
