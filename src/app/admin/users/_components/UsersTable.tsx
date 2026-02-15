'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { usersQueryOptions } from '@/lib/admin/queries/users'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { ArrowDown, ArrowUp, ArrowUpDown, Ban, History, KeyRound, MoreHorizontal, RotateCcw, ShieldCheck, Trash2, UserCog } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { toast } from 'sonner'
import type { CmsUser } from '@/lib/validations/user'
import { useEnableUser } from '@/lib/admin/mutations/users'
import AddUserDialog from './AddUserDialog'
import EditRoleDialog from './EditRoleDialog'
import ResetPasswordDialog from './ResetPasswordDialog'
import DisableUserDialog from './DisableUserDialog'
import DeleteUserDialog from './DeleteUserDialog'
import LoginHistoryDialog from './LoginHistoryDialog'

type SortColumn = 'email' | 'role' | 'lastSignInAt'
type SortDirection = 'asc' | 'desc'

function sortUsers(users: CmsUser[], column: SortColumn, direction: SortDirection): CmsUser[] {
  return [...users].sort((a, b) => {
    let comparison = 0
    switch (column) {
      case 'email':
        comparison = a.email.localeCompare(b.email)
        break
      case 'role':
        comparison = a.role.localeCompare(b.role)
        break
      case 'lastSignInAt': {
        const aTime = a.lastSignInAt ? new Date(a.lastSignInAt).getTime() : 0
        const bTime = b.lastSignInAt ? new Date(b.lastSignInAt).getTime() : 0
        comparison = aTime - bTime
        break
      }
    }
    return direction === 'asc' ? comparison : -comparison
  })
}

function getRoleBadgeVariant(role: string) {
  switch (role) {
    case 'super_admin':
      return 'default' as const
    case 'admin':
      return 'secondary' as const
    default:
      return 'outline' as const
  }
}

function getRoleLabel(role: string) {
  switch (role) {
    case 'super_admin':
      return 'Super Admin'
    case 'admin':
      return 'Admin'
    case 'user':
      return 'User'
    default:
      return role
  }
}

function getStatusInfo(user: CmsUser): { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline'; className?: string } {
  if (!user.isActive && user.deletedAt) {
    return { label: 'Deleted', variant: 'destructive' }
  }
  if (!user.isActive) {
    return { label: 'Disabled', variant: 'secondary', className: 'bg-amber-100 text-amber-800 border-amber-200' }
  }
  if (!user.isConfirmed) {
    return { label: 'Invited', variant: 'outline' }
  }
  return { label: 'Active', variant: 'default' }
}

function SortIcon({ column, sortColumn, sortDirection }: { column: SortColumn; sortColumn: SortColumn; sortDirection: SortDirection }) {
  if (column !== sortColumn) return <ArrowUpDown className="ml-1 h-3 w-3" />
  return sortDirection === 'asc'
    ? <ArrowUp className="ml-1 h-3 w-3" />
    : <ArrowDown className="ml-1 h-3 w-3" />
}

interface UsersTableProps {
  currentAuthUserId: string
}

export default function UsersTable({ currentAuthUserId }: UsersTableProps) {
  const { data: users, isLoading, isError } = useQuery(usersQueryOptions)
  const [editingUser, setEditingUser] = useState<CmsUser | null>(null)
  const [resettingUser, setResettingUser] = useState<CmsUser | null>(null)
  const [disablingUser, setDisablingUser] = useState<CmsUser | null>(null)
  const [deletingUser, setDeletingUser] = useState<CmsUser | null>(null)
  const [viewingHistory, setViewingHistory] = useState<CmsUser | null>(null)
  const [sortColumn, setSortColumn] = useState<SortColumn>('email')
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')
  const enableUser = useEnableUser()

  function handleSort(column: SortColumn) {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortColumn(column)
      setSortDirection('asc')
    }
  }

  async function handleEnableUser(user: CmsUser) {
    try {
      await enableUser.mutateAsync(user.id)
      toast.success(`User ${user.email} has been enabled`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error'
      toast.error('Failed to enable user', { description: message })
    }
  }

  if (isLoading) {
    return (
      <div className="p-4" data-testid="users-table-loading">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="mb-3 flex gap-4">
            <Skeleton className="h-5 w-1/4" />
            <Skeleton className="h-5 w-1/6" />
            <Skeleton className="h-5 w-1/6" />
            <Skeleton className="h-5 w-1/4" />
            <Skeleton className="h-5 w-1/6" />
          </div>
        ))}
      </div>
    )
  }

  if (isError) {
    return (
      <div className="p-6 text-center text-sm text-destructive" data-testid="users-table-error">
        Failed to load users. Please try again later.
      </div>
    )
  }

  const displayUsers = users ?? []
  const sortedUsers = sortUsers(displayUsers, sortColumn, sortDirection)

  return (
    <>
      <div className="flex items-center justify-between border-b border-border p-4">
        <p className="text-sm text-muted-foreground">
          {displayUsers.length} {displayUsers.length === 1 ? 'user' : 'users'}
        </p>
        <AddUserDialog />
      </div>

      {displayUsers.length === 0 ? (
        <div className="p-6 text-center text-sm text-muted-foreground" data-testid="users-empty-state">
          No users found. Add a user to get started.
        </div>
      ) : (
        <Table data-testid="users-table">
          <TableHeader>
            <TableRow>
              <TableHead>
                <button
                  type="button"
                  onClick={() => handleSort('email')}
                  className="inline-flex min-h-11 items-center hover:text-foreground"
                  data-testid="sort-email"
                >
                  Email
                  <SortIcon column="email" sortColumn={sortColumn} sortDirection={sortDirection} />
                </button>
              </TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => handleSort('role')}
                  className="inline-flex min-h-11 items-center hover:text-foreground"
                  data-testid="sort-role"
                >
                  Role
                  <SortIcon column="role" sortColumn={sortColumn} sortDirection={sortDirection} />
                </button>
              </TableHead>
              <TableHead>Status</TableHead>
              <TableHead>
                <button
                  type="button"
                  onClick={() => handleSort('lastSignInAt')}
                  className="inline-flex min-h-11 items-center hover:text-foreground"
                  data-testid="sort-last-login"
                >
                  Last Login
                  <SortIcon column="lastSignInAt" sortColumn={sortColumn} sortDirection={sortDirection} />
                </button>
              </TableHead>
              <TableHead className={cn('w-[100px]')}>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedUsers.map((user) => {
              const statusInfo = getStatusInfo(user)
              const isActive = user.isActive && !user.deletedAt
              const isDisabled = !user.isActive && !user.deletedAt
              const isDeleted = !user.isActive && !!user.deletedAt
              return (
                <TableRow key={user.id} data-testid={`user-row-${user.id}`}>
                  <TableCell className="font-medium">{user.email}</TableCell>
                  <TableCell>
                    <Badge variant={getRoleBadgeVariant(user.role)}>
                      {getRoleLabel(user.role)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusInfo.variant} className={statusInfo.className}>
                      {statusInfo.label}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {user.lastSignInAt
                      ? formatDistanceToNow(new Date(user.lastSignInAt), { addSuffix: true })
                      : 'Never'}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          data-testid={`user-actions-${user.id}`}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                          <span className="sr-only">Open menu</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => setViewingHistory(user)}
                          data-testid={`login-history-${user.id}`}
                        >
                          <History className="mr-2 h-4 w-4" />
                          Login History
                        </DropdownMenuItem>
                        {user.id !== currentAuthUserId && isActive && (
                          <>
                            <DropdownMenuItem
                              onSelect={() => setEditingUser(user)}
                              data-testid={`change-role-${user.id}`}
                            >
                              <UserCog className="mr-2 h-4 w-4" />
                              Change Role
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => setResettingUser(user)}
                              data-testid={`reset-password-${user.id}`}
                            >
                              <KeyRound className="mr-2 h-4 w-4" />
                              Reset Password
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => setDisablingUser(user)}
                              data-testid={`disable-${user.id}`}
                            >
                              <Ban className="mr-2 h-4 w-4" />
                              Disable
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onSelect={() => setDeletingUser(user)}
                              className="text-destructive"
                              data-testid={`delete-${user.id}`}
                            >
                              <Trash2 className="mr-2 h-4 w-4" />
                              Delete
                            </DropdownMenuItem>
                          </>
                        )}
                        {user.id !== currentAuthUserId && isDisabled && (
                          <DropdownMenuItem
                            onSelect={() => handleEnableUser(user)}
                            data-testid={`enable-${user.id}`}
                          >
                            <ShieldCheck className="mr-2 h-4 w-4" />
                            Enable
                          </DropdownMenuItem>
                        )}
                        {user.id !== currentAuthUserId && isDeleted && (
                          <DropdownMenuItem
                            onSelect={() => handleEnableUser(user)}
                            data-testid={`restore-${user.id}`}
                          >
                            <RotateCcw className="mr-2 h-4 w-4" />
                            Restore
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}

      {editingUser && (
        <EditRoleDialog
          user={editingUser}
          open={!!editingUser}
          onOpenChange={(open) => {
            if (!open) setEditingUser(null)
          }}
        />
      )}

      {resettingUser && (
        <ResetPasswordDialog
          user={resettingUser}
          open={!!resettingUser}
          onOpenChange={(open) => {
            if (!open) setResettingUser(null)
          }}
        />
      )}

      {disablingUser && (
        <DisableUserDialog
          user={disablingUser}
          open={!!disablingUser}
          onOpenChange={(open) => {
            if (!open) setDisablingUser(null)
          }}
        />
      )}

      {deletingUser && (
        <DeleteUserDialog
          user={deletingUser}
          open={!!deletingUser}
          onOpenChange={(open) => {
            if (!open) setDeletingUser(null)
          }}
        />
      )}

      <LoginHistoryDialog
        user={viewingHistory}
        open={!!viewingHistory}
        onOpenChange={(open) => {
          if (!open) setViewingHistory(null)
        }}
      />
    </>
  )
}
