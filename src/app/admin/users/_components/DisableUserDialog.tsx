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
import { useDisableUser } from '@/lib/admin/mutations/users'

interface DisableUserDialogProps {
  user: CmsUser
  open: boolean
  onOpenChange: (open: boolean) => void
}

export default function DisableUserDialog({ user, open, onOpenChange }: DisableUserDialogProps) {
  const disableUser = useDisableUser()

  async function handleConfirm(e: React.MouseEvent) {
    e.preventDefault() // AlertDialogAction auto-closes — prevent for async
    try {
      await disableUser.mutateAsync(user.id)
      toast.success(`User ${user.email} has been disabled`)
      onOpenChange(false)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      if (message === 'At least one Super Admin is required') {
        toast.error(message)
      } else {
        toast.error('Failed to disable user', { description: message })
      }
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent data-testid="disable-user-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>Disable User</AlertDialogTitle>
          <AlertDialogDescription>
            <strong>{user.email}</strong> will immediately lose CMS access. You can re-enable the
            account later.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="disable-user-cancel">Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={disableUser.isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            data-testid="disable-user-confirm"
          >
            {disableUser.isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Disabling...
              </>
            ) : (
              'Disable User'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
