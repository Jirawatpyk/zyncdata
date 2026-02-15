import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import DisableUserDialog from './DisableUserDialog'
import { createQueryWrapper } from '@/lib/test-utils'
import { createMockCmsUser } from '@/lib/test-utils/mock-factories'
import { toast } from 'sonner'

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}))

const mockMutateAsync = vi.fn()

vi.mock('@/lib/admin/mutations/users', () => ({
  useDisableUser: vi.fn(() => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  })),
}))

import { useDisableUser } from '@/lib/admin/mutations/users'

const defaultUser = createMockCmsUser({ id: 'user-002', email: 'target@dxt.com', role: 'admin' })

describe('DisableUserDialog', () => {
  const mockOnOpenChange = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should render confirmation dialog with user email', () => {
    render(
      <DisableUserDialog user={defaultUser} open={true} onOpenChange={mockOnOpenChange} />,
      { wrapper: createQueryWrapper() },
    )

    expect(screen.getByTestId('disable-user-dialog')).toBeInTheDocument()
    expect(screen.getByText(/target@dxt.com/)).toBeInTheDocument()
    expect(screen.getByText(/will immediately lose CMS access/i)).toBeInTheDocument()
  })

  it('should show success toast and close on confirm', async () => {
    mockMutateAsync.mockResolvedValue({})

    render(
      <DisableUserDialog user={defaultUser} open={true} onOpenChange={mockOnOpenChange} />,
      { wrapper: createQueryWrapper() },
    )

    fireEvent.click(screen.getByTestId('disable-user-confirm'))

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith('user-002')
    })

    expect(toast.success).toHaveBeenCalledWith('User target@dxt.com has been disabled')
    expect(mockOnOpenChange).toHaveBeenCalledWith(false)
  })

  it('should show error toast on failure', async () => {
    mockMutateAsync.mockRejectedValue(new Error('Service error'))

    render(
      <DisableUserDialog user={defaultUser} open={true} onOpenChange={mockOnOpenChange} />,
      { wrapper: createQueryWrapper() },
    )

    fireEvent.click(screen.getByTestId('disable-user-confirm'))

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Failed to disable user',
        expect.objectContaining({ description: 'Service error' }),
      )
    })
  })

  it('should not render when open is false', () => {
    render(
      <DisableUserDialog user={defaultUser} open={false} onOpenChange={mockOnOpenChange} />,
      { wrapper: createQueryWrapper() },
    )

    expect(screen.queryByTestId('disable-user-dialog')).not.toBeInTheDocument()
  })

  it('should show spinner when pending', () => {
    vi.mocked(useDisableUser).mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: true,
    } as unknown as ReturnType<typeof useDisableUser>)

    render(
      <DisableUserDialog user={defaultUser} open={true} onOpenChange={mockOnOpenChange} />,
      { wrapper: createQueryWrapper() },
    )

    const confirmButton = screen.getByTestId('disable-user-confirm')
    expect(confirmButton).toBeDisabled()
    expect(screen.getByText('Disabling...')).toBeInTheDocument()
  })
})
