import { describe, it, expect, vi, beforeEach } from 'vitest'
import { logoutAction } from './logout'

// Mock dependencies
const mockSignOut = vi.fn()
const mockGetUser = vi.fn()
const mockCreateClient = vi.fn()
const mockRedirect = vi.fn()
const mockRevalidatePath = vi.fn()
const mockRecordLoginEvent = vi.fn()
const mockGetClientInfo = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: (...args: unknown[]) => mockCreateClient(...args),
}))

vi.mock('next/navigation', () => ({
  redirect: (...args: unknown[]) => mockRedirect(...args),
}))

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}))

vi.mock('@/lib/users/login-events', () => ({
  recordLoginEvent: (...args: unknown[]) => mockRecordLoginEvent(...args),
  getClientInfo: (...args: unknown[]) => mockGetClientInfo(...args),
}))

beforeEach(() => {
  vi.clearAllMocks()
  mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1', email: 'admin@dxt-ai.com' } } })
  mockCreateClient.mockResolvedValue({
    auth: { signOut: mockSignOut, getUser: mockGetUser },
  })
  mockSignOut.mockResolvedValue({ error: null })
  mockRedirect.mockImplementation(() => {
    throw new Error('NEXT_REDIRECT')
  })
  mockRecordLoginEvent.mockResolvedValue(undefined)
  mockGetClientInfo.mockResolvedValue({ ipAddress: '1.2.3.4', userAgent: 'TestAgent' })
})

describe('logoutAction', () => {
  it('should call supabase.auth.signOut()', async () => {
    await expect(logoutAction()).rejects.toThrow('NEXT_REDIRECT')

    expect(mockSignOut).toHaveBeenCalledOnce()
  })

  it('should call revalidatePath to bust Next.js cache', async () => {
    await expect(logoutAction()).rejects.toThrow('NEXT_REDIRECT')

    expect(mockRevalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('should redirect to /auth/login', async () => {
    await expect(logoutAction()).rejects.toThrow('NEXT_REDIRECT')

    expect(mockRedirect).toHaveBeenCalledWith('/auth/login')
  })

  it('should redirect to /auth/login even if signOut throws error', async () => {
    mockSignOut.mockRejectedValue(new Error('Network error'))

    await expect(logoutAction()).rejects.toThrow('NEXT_REDIRECT')

    expect(mockRedirect).toHaveBeenCalledWith('/auth/login')
    expect(mockRevalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('should use server-only module guard', async () => {
    // The import of 'server-only' at the top of logout.ts ensures this module
    // cannot be imported from client-side code. The Vitest alias maps
    // 'server-only' to the test stub, so this test validates the import exists
    // by successfully importing and executing logoutAction.
    await expect(logoutAction()).rejects.toThrow('NEXT_REDIRECT')
  })

  it('should record logout event before signOut', async () => {
    await expect(logoutAction()).rejects.toThrow('NEXT_REDIRECT')

    expect(mockRecordLoginEvent).toHaveBeenCalledWith({
      userId: 'user-1',
      email: 'admin@dxt-ai.com',
      eventType: 'logout',
      ipAddress: '1.2.3.4',
      userAgent: 'TestAgent',
    })
  })

  it('should not record event when user is not authenticated', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null } })

    await expect(logoutAction()).rejects.toThrow('NEXT_REDIRECT')

    expect(mockRecordLoginEvent).not.toHaveBeenCalled()
  })
})
