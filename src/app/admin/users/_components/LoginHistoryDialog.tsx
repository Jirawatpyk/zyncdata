'use client'

import { useQuery } from '@tanstack/react-query'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { format } from 'date-fns'
import type { CmsUser } from '@/lib/validations/user'
import type { LoginEventType } from '@/lib/validations/user'
import { loginHistoryQueryOptions } from '@/lib/admin/queries/login-history'

function getEventBadge(eventType: LoginEventType): { label: string; variant: 'default' | 'destructive' | 'secondary' } {
  switch (eventType) {
    case 'login_success':
      return { label: 'Login', variant: 'default' }
    case 'login_failure':
      return { label: 'Failed', variant: 'destructive' }
    case 'mfa_failure':
      return { label: 'MFA Failed', variant: 'destructive' }
    case 'logout':
      return { label: 'Logout', variant: 'secondary' }
  }
}

interface LoginHistoryDialogProps {
  user: CmsUser | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export default function LoginHistoryDialog({ user, open, onOpenChange }: LoginHistoryDialogProps) {
  const { data: events, isLoading } = useQuery({
    ...loginHistoryQueryOptions(user?.id ?? ''),
    enabled: open && !!user?.id,
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" data-testid="login-history-dialog">
        <DialogHeader>
          <DialogTitle>Login History</DialogTitle>
          <DialogDescription>{user?.email}</DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="space-y-3" data-testid="login-history-loading">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="flex gap-4">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-4 w-1/4" />
                <Skeleton className="h-4 w-1/4" />
              </div>
            ))}
          </div>
        ) : !events || events.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground" data-testid="login-history-empty">
            No login activity recorded
          </p>
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date/Time</TableHead>
                  <TableHead>Event</TableHead>
                  <TableHead>IP Address</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.map((event) => {
                  const badge = getEventBadge(event.eventType as LoginEventType)
                  return (
                    <TableRow key={event.id} data-testid={`login-event-${event.id}`}>
                      <TableCell className="text-sm">
                        {format(new Date(event.createdAt), 'MMM d, yyyy HH:mm')}
                      </TableCell>
                      <TableCell>
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {event.ipAddress || '\u2014'}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            <p className="text-xs text-muted-foreground">
              Showing last {events.length} events
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
