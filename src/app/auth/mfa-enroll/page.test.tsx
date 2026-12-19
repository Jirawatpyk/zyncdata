import { describe, it, expect, vi, beforeEach } from 'vitest'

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

vi.mock('./_components/MfaEnrollForm', () => ({
  default: ({ next }: { next?: string | null }) => (
    <div data-testid="mfa-enroll-form" data-next={next ?? ''}>
      MfaEnrollForm
    </div>
  ),
}))

import { render, screen } from '@testing-library/react'
import MfaEnrollPage, { metadata } from './page'

const params = (next?: string) => ({ searchParams: Promise.resolve(next === undefined ? {} : { next }) })

beforeEach(() => {
  vi.clearAllMocks()
})

describe('MfaEnrollPage', () => {
  it('should redirect to login when user is not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    await expect(MfaEnrollPage(params())).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/auth/login')
  })

  it('should redirect to mfa-verify when MFA is enrolled but needs verification', async () => {
    mockGetCurrentUser.mockResolvedValue({ id: 'u1' })
    mockGetMfaStatus.mockResolvedValue({
      hasNoFactors: false,
      needsMfaVerification: true,
    })

    await expect(MfaEnrollPage(params())).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/auth/mfa-verify')
  })

  it('should redirect to dashboard when MFA is fully verified', async () => {
    mockGetCurrentUser.mockResolvedValue({ id: 'u1' })
    mockGetMfaStatus.mockResolvedValue({
      hasNoFactors: false,
      needsMfaVerification: false,
    })

    await expect(MfaEnrollPage(params())).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/admin')
  })

  it('should render MfaEnrollForm when user is authenticated with no factors', async () => {
    mockGetCurrentUser.mockResolvedValue({ id: 'u1' })
    mockGetMfaStatus.mockResolvedValue({
      hasNoFactors: true,
      needsMfaVerification: false,
    })

    const result = await MfaEnrollPage(params())
    expect(result).toBeTruthy()
    expect(mockRedirect).not.toHaveBeenCalled()
  })

  describe('?next= across the MFA hop', () => {
    it('carries a safe next to verify, to login, and to the end', async () => {
      mockGetCurrentUser.mockResolvedValue({ id: 'user-1' })
      mockGetMfaStatus.mockResolvedValue({ hasNoFactors: false, needsMfaVerification: true })
      await expect(MfaEnrollPage(params('/#sy-abc'))).rejects.toThrow('NEXT_REDIRECT')
      expect(mockRedirect).toHaveBeenLastCalledWith('/auth/mfa-verify?next=%2F%23sy-abc')

      mockGetMfaStatus.mockResolvedValue({ hasNoFactors: false, needsMfaVerification: false })
      await expect(MfaEnrollPage(params('/#sy-abc'))).rejects.toThrow('NEXT_REDIRECT')
      expect(mockRedirect).toHaveBeenLastCalledWith('/#sy-abc')

      mockGetCurrentUser.mockResolvedValue(null)
      await expect(MfaEnrollPage(params('/#sy-abc'))).rejects.toThrow('NEXT_REDIRECT')
      expect(mockRedirect).toHaveBeenLastCalledWith('/auth/login?next=%2F%23sy-abc')
    })

    it('hands the safe next to the form; an unsafe one is dropped', async () => {
      mockGetCurrentUser.mockResolvedValue({ id: 'user-1' })
      mockGetMfaStatus.mockResolvedValue({ hasNoFactors: true, needsMfaVerification: false })
      const { unmount } = render(await MfaEnrollPage(params('/#sy-abc')))
      expect(screen.getByTestId('mfa-enroll-form')).toHaveAttribute('data-next', '/#sy-abc')
      unmount()
      render(await MfaEnrollPage(params('//evil.com')))
      expect(screen.getByTestId('mfa-enroll-form')).toHaveAttribute('data-next', '')
    })
  })

  it('should export correct metadata', () => {
    expect(metadata).toEqual({
      title: 'MFA Setup | zyncdata',
      description: 'Set up multi-factor authentication for your account',
    })
  })
})
