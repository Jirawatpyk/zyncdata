import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import DeleteUserDialog from './DeleteUserDialog'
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
  useDeleteUser: vi.fn(() => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  })),
}))

import { useDeleteUser } from '@/lib/admin/mutations/users'

const defaultUser = createMockCmsUser({ id: 'user-002', email: 'target@dxt.com', role: 'admin' })

describe('DeleteUserDialog', () => {
  const mockOnOpenChange = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should render confirmation dialog with user email and 30-day notice', () => {
    render(
      <DeleteUserDialog user={defaultUser} open={true} onOpenChange={mockOnOpenChange} />,
      { wrapper: createQueryWrapper() },
    )

    expect(screen.getByTestId('delete-user-dialog')).toBeInTheDocument()
    expect(screen.getByText(/target@dxt.com/)).toBeInTheDocument()
    expect(screen.getByText(/undone within 30 days/i)).toBeInTheDocument()
  })

  it('should show success toast and close on confirm', async () => {
    mockMutateAsync.mockResolvedValue({ email: 'target@dxt.com' })

    render(
      <DeleteUserDialog user={defaultUser} open={true} onOpenChange={mockOnOpenChange} />,
      { wrapper: createQueryWrapper() },
    )

    fireEvent.click(screen.getByTestId('delete-user-confirm'))

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith('user-002')
    })

    expect(toast.success).toHaveBeenCalledWith('User target@dxt.com has been deleted')
    expect(mockOnOpenChange).toHaveBeenCalledWith(false)
  })

  it('should show error toast on failure', async () => {
    mockMutateAsync.mockRejectedValue(new Error('Service error'))

    render(
      <DeleteUserDialog user={defaultUser} open={true} onOpenChange={mockOnOpenChange} />,
      { wrapper: createQueryWrapper() },
    )

    fireEvent.click(screen.getByTestId('delete-user-confirm'))

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Failed to delete user',
        expect.objectContaining({ description: 'Service error' }),
      )
    })
  })

  it('should not render when open is false', () => {
    render(
      <DeleteUserDialog user={defaultUser} open={false} onOpenChange={mockOnOpenChange} />,
      { wrapper: createQueryWrapper() },
    )

    expect(screen.queryByTestId('delete-user-dialog')).not.toBeInTheDocument()
  })

  it('should show spinner when pending', () => {
    vi.mocked(useDeleteUser).mockReturnValue({
      mutateAsync: mockMutateAsync,
      isPending: true,
    } as unknown as ReturnType<typeof useDeleteUser>)

    render(
      <DeleteUserDialog user={defaultUser} open={true} onOpenChange={mockOnOpenChange} />,
      { wrapper: createQueryWrapper() },
    )

    const confirmButton = screen.getByTestId('delete-user-confirm')
    expect(confirmButton).toBeDisabled()
    expect(screen.getByText('Deleting...')).toBeInTheDocument()
  })
})
