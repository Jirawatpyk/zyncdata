import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import UsersTable from './UsersTable'
import { createQueryWrapper } from '@/lib/test-utils'
import { createMockCmsUser, createMockCmsUserList } from '@/lib/test-utils/mock-factories'

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

const mockFetch = vi.fn()
global.fetch = mockFetch

describe('UsersTable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should render loading skeleton initially', () => {
    mockFetch.mockImplementation(() => new Promise(() => {}))
    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    expect(screen.getByTestId('users-table-loading')).toBeInTheDocument()
  })

  it('should render users table when data loaded', async () => {
    const users = [
      createMockCmsUser({ id: 'u1', email: 'admin@dxt.com', role: 'admin', isConfirmed: true }),
      createMockCmsUser({ id: 'u2', email: 'viewer@dxt.com', role: 'user', isConfirmed: false }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('users-table')).toBeInTheDocument()
    })

    expect(screen.getByText('admin@dxt.com')).toBeInTheDocument()
    expect(screen.getByText('viewer@dxt.com')).toBeInTheDocument()
    expect(screen.getByText('Admin')).toBeInTheDocument()
    expect(screen.getByText('User')).toBeInTheDocument()
    expect(screen.getByText('Active')).toBeInTheDocument()
    expect(screen.getByText('Invited')).toBeInTheDocument()
  })

  it('should render empty state when no users exist', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: [], error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('users-empty-state')).toBeInTheDocument()
    })

    expect(screen.getByText(/No users found/)).toBeInTheDocument()
  })

  it('should render error state when fetch fails', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 500,
      json: () =>
        Promise.resolve({
          data: null,
          error: { message: 'Server error', code: 'INTERNAL_ERROR' },
        }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('users-table-error')).toBeInTheDocument()
    })

    expect(screen.getByText(/Failed to load users/)).toBeInTheDocument()
  })

  it('should display user count', async () => {
    const users = createMockCmsUserList(3)
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByText('3 users')).toBeInTheDocument()
    })
  })

  it('should display singular user count for 1 user', async () => {
    const users = [createMockCmsUser()]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByText('1 user')).toBeInTheDocument()
    })
  })

  it('should display "Never" for users who have not logged in', async () => {
    const users = [createMockCmsUser({ lastSignInAt: null })]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByText('Never')).toBeInTheDocument()
    })
  })

  it('should display Super Admin role badge', async () => {
    const users = [createMockCmsUser({ role: 'super_admin' })]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByText('Super Admin')).toBeInTheDocument()
    })
  })

  it('should render Add User button', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: [], error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('add-user-button')).toBeInTheDocument()
    })
  })

  it('should render actions button for other users', async () => {
    const users = [
      createMockCmsUser({ id: 'user-other', email: 'other@dxt.com', role: 'admin' }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('user-actions-user-other')).toBeInTheDocument()
    })
  })

  it('should show only Login History for current user in dropdown', async () => {
    const users = [
      createMockCmsUser({ id: 'current-user-id', email: 'me@dxt.com', role: 'super_admin' }),
      createMockCmsUser({ id: 'user-other', email: 'other@dxt.com', role: 'admin' }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('users-table')).toBeInTheDocument()
    })

    // Current user has actions button (for Login History)
    expect(screen.getByTestId('user-actions-current-user-id')).toBeInTheDocument()

    fireEvent.pointerDown(screen.getByTestId('user-actions-current-user-id'), { button: 0, pointerId: 1, pointerType: 'mouse' })

    await waitFor(() => {
      expect(screen.getByTestId('login-history-current-user-id')).toBeInTheDocument()
    })
    // Should NOT show management actions for self
    expect(screen.queryByTestId('change-role-current-user-id')).not.toBeInTheDocument()
    expect(screen.queryByTestId('disable-current-user-id')).not.toBeInTheDocument()
  })

  it('should open dropdown menu with Change Role option', async () => {
    const users = [
      createMockCmsUser({ id: 'user-other', email: 'other@dxt.com', role: 'admin' }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('user-actions-user-other')).toBeInTheDocument()
    })

    // Open the dropdown — Radix needs pointerDown in JSDOM
    fireEvent.pointerDown(screen.getByTestId('user-actions-user-other'), { button: 0, pointerId: 1, pointerType: 'mouse' })

    await waitFor(() => {
      expect(screen.getByTestId('change-role-user-other')).toBeInTheDocument()
    })
    expect(screen.getByText('Change Role')).toBeInTheDocument()
  })

  it('should open EditRoleDialog when Change Role clicked', async () => {
    const users = [
      createMockCmsUser({ id: 'user-other', email: 'other@dxt.com', role: 'admin' }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('user-actions-user-other')).toBeInTheDocument()
    })

    // Open dropdown — Radix needs pointerDown in JSDOM
    fireEvent.pointerDown(screen.getByTestId('user-actions-user-other'), { button: 0, pointerId: 1, pointerType: 'mouse' })

    await waitFor(() => {
      expect(screen.getByTestId('change-role-user-other')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('change-role-user-other'))

    await waitFor(() => {
      expect(screen.getByTestId('edit-role-dialog')).toBeInTheDocument()
    })
    // Email appears both in table row and dialog
    expect(screen.getAllByText('other@dxt.com').length).toBeGreaterThanOrEqual(2)
  })

  it('should show Reset Password option in dropdown', async () => {
    const users = [
      createMockCmsUser({ id: 'user-other', email: 'other@dxt.com', role: 'admin' }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('user-actions-user-other')).toBeInTheDocument()
    })

    fireEvent.pointerDown(screen.getByTestId('user-actions-user-other'), { button: 0, pointerId: 1, pointerType: 'mouse' })

    await waitFor(() => {
      expect(screen.getByTestId('reset-password-user-other')).toBeInTheDocument()
    })
    expect(screen.getByText('Reset Password')).toBeInTheDocument()
  })

  it('should open ResetPasswordDialog when Reset Password clicked', async () => {
    const users = [
      createMockCmsUser({ id: 'user-other', email: 'other@dxt.com', role: 'admin' }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('user-actions-user-other')).toBeInTheDocument()
    })

    fireEvent.pointerDown(screen.getByTestId('user-actions-user-other'), { button: 0, pointerId: 1, pointerType: 'mouse' })

    await waitFor(() => {
      expect(screen.getByTestId('reset-password-user-other')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('reset-password-user-other'))

    await waitFor(() => {
      expect(screen.getByTestId('reset-password-dialog')).toBeInTheDocument()
    })
  })

  it('should display Disabled badge for banned users', async () => {
    const users = [
      createMockCmsUser({ id: 'u-dis', email: 'disabled@dxt.com', isActive: false, deletedAt: null }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByText('Disabled')).toBeInTheDocument()
    })
  })

  it('should display Deleted badge for soft-deleted users', async () => {
    const users = [
      createMockCmsUser({ id: 'u-del', email: 'deleted@dxt.com', isActive: false, deletedAt: '2026-02-14T00:00:00Z' }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByText('Deleted')).toBeInTheDocument()
    })
  })

  it('should show Disable and Delete actions for active users', async () => {
    const users = [
      createMockCmsUser({ id: 'user-active', email: 'active@dxt.com', isActive: true }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('user-actions-user-active')).toBeInTheDocument()
    })

    fireEvent.pointerDown(screen.getByTestId('user-actions-user-active'), { button: 0, pointerId: 1, pointerType: 'mouse' })

    await waitFor(() => {
      expect(screen.getByTestId('disable-user-active')).toBeInTheDocument()
      expect(screen.getByTestId('delete-user-active')).toBeInTheDocument()
    })
  })

  it('should show Enable action for disabled users', async () => {
    const users = [
      createMockCmsUser({ id: 'user-dis', email: 'dis@dxt.com', isActive: false, deletedAt: null }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('user-actions-user-dis')).toBeInTheDocument()
    })

    fireEvent.pointerDown(screen.getByTestId('user-actions-user-dis'), { button: 0, pointerId: 1, pointerType: 'mouse' })

    await waitFor(() => {
      expect(screen.getByTestId('enable-user-dis')).toBeInTheDocument()
    })
    // Should NOT show Change Role or Reset Password for disabled users
    expect(screen.queryByTestId('change-role-user-dis')).not.toBeInTheDocument()
  })

  it('should show Restore action for deleted users', async () => {
    const users = [
      createMockCmsUser({ id: 'user-del', email: 'del@dxt.com', isActive: false, deletedAt: '2026-02-14T00:00:00Z' }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('user-actions-user-del')).toBeInTheDocument()
    })

    fireEvent.pointerDown(screen.getByTestId('user-actions-user-del'), { button: 0, pointerId: 1, pointerType: 'mouse' })

    await waitFor(() => {
      expect(screen.getByTestId('restore-user-del')).toBeInTheDocument()
    })
  })

  it('should sort users by email ascending by default', async () => {
    const users = [
      createMockCmsUser({ id: 'u1', email: 'charlie@dxt.com' }),
      createMockCmsUser({ id: 'u2', email: 'alice@dxt.com' }),
      createMockCmsUser({ id: 'u3', email: 'bob@dxt.com' }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('users-table')).toBeInTheDocument()
    })

    const rows = screen.getAllByTestId(/^user-row-/)
    expect(rows[0]).toHaveAttribute('data-testid', 'user-row-u2') // alice
    expect(rows[1]).toHaveAttribute('data-testid', 'user-row-u3') // bob
    expect(rows[2]).toHaveAttribute('data-testid', 'user-row-u1') // charlie
  })

  it('should toggle email sort to descending on second click', async () => {
    const users = [
      createMockCmsUser({ id: 'u1', email: 'charlie@dxt.com' }),
      createMockCmsUser({ id: 'u2', email: 'alice@dxt.com' }),
      createMockCmsUser({ id: 'u3', email: 'bob@dxt.com' }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('users-table')).toBeInTheDocument()
    })

    // Click email header to toggle to desc
    fireEvent.click(screen.getByTestId('sort-email'))

    const rows = screen.getAllByTestId(/^user-row-/)
    expect(rows[0]).toHaveAttribute('data-testid', 'user-row-u1') // charlie
    expect(rows[1]).toHaveAttribute('data-testid', 'user-row-u3') // bob
    expect(rows[2]).toHaveAttribute('data-testid', 'user-row-u2') // alice
  })

  it('should sort users by last login when header clicked', async () => {
    const users = [
      createMockCmsUser({ id: 'u1', email: 'a@dxt.com', lastSignInAt: '2026-02-10T00:00:00Z' }),
      createMockCmsUser({ id: 'u2', email: 'b@dxt.com', lastSignInAt: '2026-02-15T00:00:00Z' }),
      createMockCmsUser({ id: 'u3', email: 'c@dxt.com', lastSignInAt: null }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('users-table')).toBeInTheDocument()
    })

    // Click last login header → asc (null=0 first, then oldest, then newest)
    fireEvent.click(screen.getByTestId('sort-last-login'))

    const rows = screen.getAllByTestId(/^user-row-/)
    expect(rows[0]).toHaveAttribute('data-testid', 'user-row-u3') // null (0)
    expect(rows[1]).toHaveAttribute('data-testid', 'user-row-u1') // Feb 10
    expect(rows[2]).toHaveAttribute('data-testid', 'user-row-u2') // Feb 15
  })

  it('should sort last login descending on second click', async () => {
    const users = [
      createMockCmsUser({ id: 'u1', email: 'a@dxt.com', lastSignInAt: '2026-02-10T00:00:00Z' }),
      createMockCmsUser({ id: 'u2', email: 'b@dxt.com', lastSignInAt: '2026-02-15T00:00:00Z' }),
      createMockCmsUser({ id: 'u3', email: 'c@dxt.com', lastSignInAt: null }),
    ]
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ data: users, error: null }),
    })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('users-table')).toBeInTheDocument()
    })

    // Click last login header twice → first asc, then desc
    fireEvent.click(screen.getByTestId('sort-last-login'))
    fireEvent.click(screen.getByTestId('sort-last-login'))

    const rows = screen.getAllByTestId(/^user-row-/)
    expect(rows[0]).toHaveAttribute('data-testid', 'user-row-u2') // Feb 15
    expect(rows[1]).toHaveAttribute('data-testid', 'user-row-u1') // Feb 10
    expect(rows[2]).toHaveAttribute('data-testid', 'user-row-u3') // null (0)
  })

  it('should open LoginHistoryDialog when Login History clicked', async () => {
    const users = [
      createMockCmsUser({ id: 'user-other', email: 'other@dxt.com', role: 'admin' }),
    ]
    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: users, error: null }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: [], error: null }),
      })

    render(<UsersTable currentAuthUserId="current-user-id" />, { wrapper: createQueryWrapper() })

    await waitFor(() => {
      expect(screen.getByTestId('user-actions-user-other')).toBeInTheDocument()
    })

    fireEvent.pointerDown(screen.getByTestId('user-actions-user-other'), { button: 0, pointerId: 1, pointerType: 'mouse' })

    await waitFor(() => {
      expect(screen.getByTestId('login-history-user-other')).toBeInTheDocument()
    })

    fireEvent.click(screen.getByTestId('login-history-user-other'))

    await waitFor(() => {
      expect(screen.getByTestId('login-history-dialog')).toBeInTheDocument()
    })
  })
})
