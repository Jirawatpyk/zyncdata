import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import LoginHistoryDialog from './LoginHistoryDialog'
import { createQueryWrapper } from '@/lib/test-utils'
import { createMockCmsUser, createMockLoginEvent } from '@/lib/test-utils/mock-factories'

const mockFetch = vi.fn()
global.fetch = mockFetch

const mockUser = createMockCmsUser({ id: 'user-001', email: 'admin@dxt.com' })

describe('LoginHistoryDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should render loading skeleton when fetching', () => {
    mockFetch.mockImplementation(() => new Promise(() => {}))

    render(
      <LoginHistoryDialog user={mockUser} open={true} onOpenChange={() => {}} />,
      { wrapper: createQueryWrapper() },
    )

    expect(screen.getByTestId('login-history-loading')).toBeInTheDocument()
  })

  it('should render login events after loading', async () => {
    const events = [
      createMockLoginEvent({ id: 'evt-1', eventType: 'login_success', ipAddress: '192.168.1.1', createdAt: '2026-02-15T10:30:00Z' }),
      createMockLoginEvent({ id: 'evt-2', eventType: 'login_failure', ipAddress: '10.0.0.1', createdAt: '2026-02-14T09:15:00Z' }),
      createMockLoginEvent({ id: 'evt-3', eventType: 'logout', ipAddress: null, createdAt: '2026-02-13T18:00:00Z' }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: events, error: null }),
    })

    render(
      <LoginHistoryDialog user={mockUser} open={true} onOpenChange={() => {}} />,
      { wrapper: createQueryWrapper() },
    )

    await waitFor(() => {
      expect(screen.getByTestId('login-event-evt-1')).toBeInTheDocument()
    })

    expect(screen.getByText('Login')).toBeInTheDocument()
    expect(screen.getByText('Failed')).toBeInTheDocument()
    expect(screen.getByText('Logout')).toBeInTheDocument()
    expect(screen.getByText('192.168.1.1')).toBeInTheDocument()
    expect(screen.getByText('10.0.0.1')).toBeInTheDocument()
  })

  it('should render empty state when no events', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: [], error: null }),
    })

    render(
      <LoginHistoryDialog user={mockUser} open={true} onOpenChange={() => {}} />,
      { wrapper: createQueryWrapper() },
    )

    await waitFor(() => {
      expect(screen.getByTestId('login-history-empty')).toBeInTheDocument()
    })

    expect(screen.getByText('No login activity recorded')).toBeInTheDocument()
  })

  it('should render event type badges with correct variants', async () => {
    const events = [
      createMockLoginEvent({ id: 'evt-1', eventType: 'login_success' }),
      createMockLoginEvent({ id: 'evt-2', eventType: 'mfa_failure' }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: events, error: null }),
    })

    render(
      <LoginHistoryDialog user={mockUser} open={true} onOpenChange={() => {}} />,
      { wrapper: createQueryWrapper() },
    )

    await waitFor(() => {
      expect(screen.getByText('Login')).toBeInTheDocument()
    })

    expect(screen.getByText('MFA Failed')).toBeInTheDocument()
  })

  it('should show user email, role badge, and status badge in dialog header', () => {
    mockFetch.mockImplementation(() => new Promise(() => {}))

    render(
      <LoginHistoryDialog user={mockUser} open={true} onOpenChange={() => {}} />,
      { wrapper: createQueryWrapper() },
    )

    expect(screen.getByText('admin@dxt.com')).toBeInTheDocument()
    expect(screen.getByText('Admin')).toBeInTheDocument()
    expect(screen.getByText('Active')).toBeInTheDocument()
  })
})
