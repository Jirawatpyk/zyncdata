import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from '@testing-library/react'

const mockGetCurrentUser = vi.fn()
const mockGetMfaStatus = vi.fn()
const mockRedirect = vi.fn()

vi.mock('@/lib/auth/queries', () => ({
  getCurrentUser: (...args: unknown[]) => mockGetCurrentUser(...args),
  getMfaStatus: (...args: unknown[]) => mockGetMfaStatus(...args),
}))

vi.mock('next/navigation', () => ({
  redirect: (...args: unknown[]) => {
    mockRedirect(...args)
    throw new Error('NEXT_REDIRECT')
  },
}))

vi.mock('./_components/LoginForm', () => ({
  default: () => <div data-testid="login-form-mock">LoginForm</div>,
}))

import LoginPage, { metadata } from './page'

const params = (next?: string) => ({ searchParams: Promise.resolve(next === undefined ? {} : { next }) })

beforeEach(() => {
  vi.clearAllMocks()
  // sign-in complete unless a test says otherwise
  mockGetMfaStatus.mockResolvedValue({ hasNoFactors: false, needsMfaVerification: false })
})

describe('LoginPage', () => {
  it('[P1] should redirect to /admin when user is authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue({ id: 'u1', email: 'admin@dxt-ai.com' })

    await expect(LoginPage(params())).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/admin')
  })

  it('[P1] should render LoginForm when user is not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    const result = await LoginPage(params())

    const { container } = render(result)
    expect(container.querySelector('main')).toBeInTheDocument()
  })

  it('[P1] already signed in: goes to a safe next instead (a landing card)', async () => {
    mockGetCurrentUser.mockResolvedValue({ id: 'u1', email: 'admin@dxt-ai.com' })
    await expect(LoginPage(params('/#sy-abc'))).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/#sy-abc')
  })

  it.each(['//evil.com', 'https://evil.com', '/%2F%2Fevil.com', '/%5Cevil.com'])(
    '[P0] already signed in with an unsafe next (%s): /admin',
    async (next) => {
      mockGetCurrentUser.mockResolvedValue({ id: 'u1', email: 'admin@dxt-ai.com' })
      await expect(LoginPage(params(next))).rejects.toThrow('NEXT_REDIRECT')
      expect(mockRedirect).toHaveBeenCalledWith('/admin')
    },
  )

  it('[P0] password-only session (MFA verification due): to mfa-verify, carrying the next', async () => {
    mockGetCurrentUser.mockResolvedValue({ id: 'u1', email: 'admin@dxt-ai.com' })
    mockGetMfaStatus.mockResolvedValue({ hasNoFactors: false, needsMfaVerification: true })
    await expect(LoginPage(params('/#sy-abc'))).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledTimes(1)
    expect(mockRedirect).toHaveBeenCalledWith('/auth/mfa-verify?next=%2F%23sy-abc')
  })

  it('[P0] password-only session (no factor yet): to mfa-enroll, dropping an unsafe next', async () => {
    mockGetCurrentUser.mockResolvedValue({ id: 'u1', email: 'admin@dxt-ai.com' })
    mockGetMfaStatus.mockResolvedValue({ hasNoFactors: true, needsMfaVerification: false })
    await expect(LoginPage(params('//evil.com'))).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/auth/mfa-enroll')
  })

  it('a session whose MFA status cannot be read gets the form, not an error', async () => {
    mockGetCurrentUser.mockResolvedValue({ id: 'u1', email: 'admin@dxt-ai.com' })
    mockGetMfaStatus.mockRejectedValue(new Error('Invalid JWT structure'))
    const { container } = render(await LoginPage(params('/#sy-abc')))
    expect(mockRedirect).not.toHaveBeenCalled()
    expect(container.querySelector('[data-testid="login-form-mock"]')).toBeInTheDocument()
  })

  it('[P2] should export correct metadata', () => {
    expect(metadata).toEqual({
      title: 'Login | zyncdata',
      description: 'Sign in to the zyncdata CMS',
    })
  })
})
