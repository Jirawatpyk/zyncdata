'use client'

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import type { CmsUser } from '@/lib/validations/user'
import { useDeleteUser } from '@/lib/admin/mutations/users'

interface DeleteUserDialogProps {
  user: CmsUser
  open: boolean
  onOpenChange: (open: boolean) => void
}

export default function DeleteUserDialog({ user, open, onOpenChange }: DeleteUserDialogProps) {
  const deleteUser = useDeleteUser()

  async function handleConfirm(e: React.MouseEvent) {
    e.preventDefault() // AlertDialogAction auto-closes — prevent for async
    try {
      await deleteUser.mutateAsync(user.id)
      toast.success(`User ${user.email} has been deleted`)
      onOpenChange(false)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      if (message === 'At least one Super Admin is required') {
        toast.error(message)
      } else {
        toast.error('Failed to delete user', { description: message })
      }
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent data-testid="delete-user-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete User</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to delete <strong>{user.email}</strong>? This can be undone within
            30 days.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="delete-user-cancel">Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={deleteUser.isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            data-testid="delete-user-confirm"
          >
            {deleteUser.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Deleting...
              </>
            ) : (
              'Delete User'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
