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

vi.mock('./_components/MfaVerifyForm', () => ({
  default: ({ next }: { next?: string | null }) => (
    <div data-testid="mfa-verify-form" data-next={next ?? ''}>
      MfaVerifyForm
    </div>
  ),
}))

import MfaVerifyPage, { metadata } from './page'
import { render, screen } from '@testing-library/react'

const params = (next?: string) => ({ searchParams: Promise.resolve(next === undefined ? {} : { next }) })

beforeEach(() => {
  vi.clearAllMocks()
})

describe('MfaVerifyPage', () => {
  it('should redirect to /auth/login if not authenticated', async () => {
    mockGetCurrentUser.mockResolvedValue(null)

    await expect(MfaVerifyPage(params())).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/auth/login')
  })

  it('should redirect to /auth/mfa-enroll if no MFA factors', async () => {
    mockGetCurrentUser.mockResolvedValue({ id: 'user-1' })
    mockGetMfaStatus.mockResolvedValue({
      hasNoFactors: true,
      needsMfaVerification: false,
    })

    await expect(MfaVerifyPage(params())).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/auth/mfa-enroll')
  })

  it('should redirect to /admin if already aal2', async () => {
    mockGetCurrentUser.mockResolvedValue({ id: 'user-1' })
    mockGetMfaStatus.mockResolvedValue({
      hasNoFactors: false,
      needsMfaVerification: false,
    })

    await expect(MfaVerifyPage(params())).rejects.toThrow('NEXT_REDIRECT')
    expect(mockRedirect).toHaveBeenCalledWith('/admin')
  })

  it('should render MfaVerifyForm when MFA verification needed', async () => {
    mockGetCurrentUser.mockResolvedValue({ id: 'user-1' })
    mockGetMfaStatus.mockResolvedValue({
      hasNoFactors: false,
      needsMfaVerification: true,
    })

    const result = await MfaVerifyPage(params())
    render(result)

    expect(screen.getByTestId('mfa-verify-form')).toBeInTheDocument()
  })

  describe('?next= across the MFA hop', () => {
    it('aal2 already: goes to the safe next', async () => {
      mockGetCurrentUser.mockResolvedValue({ id: 'user-1' })
      mockGetMfaStatus.mockResolvedValue({ hasNoFactors: false, needsMfaVerification: false })
      await expect(MfaVerifyPage(params('/#sy-abc'))).rejects.toThrow('NEXT_REDIRECT')
      expect(mockRedirect).toHaveBeenCalledWith('/#sy-abc')
    })

    it('carries the next to enroll and back to login', async () => {
      mockGetCurrentUser.mockResolvedValue({ id: 'user-1' })
      mockGetMfaStatus.mockResolvedValue({ hasNoFactors: true, needsMfaVerification: false })
      await expect(MfaVerifyPage(params('/#sy-abc'))).rejects.toThrow('NEXT_REDIRECT')
      expect(mockRedirect).toHaveBeenCalledWith('/auth/mfa-enroll?next=%2F%23sy-abc')

      mockGetCurrentUser.mockResolvedValue(null)
      await expect(MfaVerifyPage(params('/#sy-abc'))).rejects.toThrow('NEXT_REDIRECT')
      expect(mockRedirect).toHaveBeenCalledWith('/auth/login?next=%2F%23sy-abc')
    })

    it('hands the safe next to the form', async () => {
      mockGetCurrentUser.mockResolvedValue({ id: 'user-1' })
      mockGetMfaStatus.mockResolvedValue({ hasNoFactors: false, needsMfaVerification: true })
      render(await MfaVerifyPage(params('/#sy-abc')))
      expect(screen.getByTestId('mfa-verify-form')).toHaveAttribute('data-next', '/#sy-abc')
    })

    it.each(['//evil.com', 'https://evil.com', '/%2F%2Fevil.com', '/%5Cevil.com'])(
      'drops an unsafe next (%s) at every exit',
      async (next) => {
        mockGetCurrentUser.mockResolvedValue({ id: 'user-1' })
        mockGetMfaStatus.mockResolvedValue({ hasNoFactors: false, needsMfaVerification: false })
        await expect(MfaVerifyPage(params(next))).rejects.toThrow('NEXT_REDIRECT')
        expect(mockRedirect).toHaveBeenLastCalledWith('/admin')
        mockGetMfaStatus.mockResolvedValue({ hasNoFactors: true, needsMfaVerification: false })
        await expect(MfaVerifyPage(params(next))).rejects.toThrow('NEXT_REDIRECT')
        expect(mockRedirect).toHaveBeenLastCalledWith('/auth/mfa-enroll')
        mockGetMfaStatus.mockResolvedValue({ hasNoFactors: false, needsMfaVerification: true })
        render(await MfaVerifyPage(params(next)))
        expect(screen.getByTestId('mfa-verify-form')).toHaveAttribute('data-next', '')
      },
    )
  })

  it('should export correct metadata', () => {
    expect(metadata).toEqual({
      title: 'Verify Identity - zyncdata',
    })
  })
})
