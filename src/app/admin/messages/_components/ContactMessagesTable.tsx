'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { formatDistanceToNow } from 'date-fns'
import { Inbox } from 'lucide-react'
import { contactMessagesQueryOptions } from '@/lib/admin/queries/contact-messages'
import { useUpdateContactMessageStatus } from '@/lib/admin/mutations/contact-messages'
import {
  CONTACT_MESSAGES_LIST_LIMIT,
  CONTACT_STATUSES,
  type ContactMessage,
  type ContactSource,
  type ContactStatus,
} from '@/lib/validations/contact'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import EmptyState from '@/components/patterns/EmptyState'
import { cn } from '@/lib/utils'

/** Messages longer than this are cut in the table until expanded */
export const MESSAGE_PREVIEW_LENGTH = 120

const STATUS_LABELS: Record<ContactStatus, string> = {
  new: 'New',
  read: 'Read',
  archived: 'Archived',
}

const SOURCE_LABELS: Record<ContactSource, string> = {
  hero: 'Hero form',
  closing: 'Closing form',
}

function isContactStatus(value: string): value is ContactStatus {
  return (CONTACT_STATUSES as readonly string[]).includes(value)
}

function formatAbsolute(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

function MessagePreview({
  message,
  expanded,
  onToggle,
}: {
  message: ContactMessage
  expanded: boolean
  onToggle: () => void
}) {
  const isLong = message.message.length > MESSAGE_PREVIEW_LENGTH
  const bodyId = `message-body-${message.id}`
  const text =
    isLong && !expanded
      ? `${message.message.slice(0, MESSAGE_PREVIEW_LENGTH).trimEnd()}…`
      : message.message

  return (
    <div className="flex flex-col items-start gap-1">
      <p
        id={bodyId}
        className="whitespace-pre-wrap break-words text-foreground"
        data-testid={`message-text-${message.id}`}
      >
        {text}
      </p>
      {isLong && (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto min-h-11 px-0"
          aria-expanded={expanded}
          aria-controls={bodyId}
          onClick={onToggle}
          data-testid={`message-toggle-${message.id}`}
        >
          {expanded ? 'Show less' : 'Show more'}
        </Button>
      )}
    </div>
  )
}

export default function ContactMessagesTable() {
  const { data: messages, isLoading, isError } = useQuery(contactMessagesQueryOptions())
  const updateStatus = useUpdateContactMessageStatus()
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => new Set())

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  if (isLoading) {
    return (
      <div className="p-4" data-testid="messages-table-loading" aria-busy="true">
        <span className="sr-only">Loading messages</span>
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="mb-3 flex gap-4">
            <Skeleton className="h-5 w-1/6" />
            <Skeleton className="h-5 w-1/6" />
            <Skeleton className="h-5 w-1/5" />
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-5 w-1/12" />
          </div>
        ))}
      </div>
    )
  }

  if (isError) {
    return (
      <div
        className="p-6 text-center text-sm text-destructive"
        role="alert"
        data-testid="messages-table-error"
      >
        Failed to load messages. Please try again later.
      </div>
    )
  }

  const list = messages ?? []

  if (list.length === 0) {
    return (
      <EmptyState
        icon={<Inbox className="h-10 w-10" />}
        title="No messages yet"
        description="Messages sent through the contact forms on the landing page appear here."
      />
    )
  }

  const newCount = list.filter((m) => m.status === 'new').length

  return (
    <>
      <div className="border-b border-border p-4">
        <p className="text-sm text-muted-foreground" data-testid="messages-count">
          {list.length} {list.length === 1 ? 'message' : 'messages'}, {newCount} new
        </p>
        {list.length >= CONTACT_MESSAGES_LIST_LIMIT && (
          <p className="mt-1 text-sm text-muted-foreground" data-testid="messages-limit-note">
            Showing the latest {CONTACT_MESSAGES_LIST_LIMIT} messages. Older ones are not listed.
          </p>
        )}
      </div>

      <Table data-testid="messages-table">
        <TableHeader>
          <TableRow>
            <TableHead>Received</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Message</TableHead>
            <TableHead>Source</TableHead>
            <TableHead className="w-[140px]">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {list.map((message) => (
            <TableRow
              key={message.id}
              data-testid={`message-row-${message.id}`}
              data-status={message.status}
              className={cn('align-top', message.status === 'archived' && 'text-muted-foreground')}
            >
              <TableCell className="text-muted-foreground">
                <time dateTime={message.createdAt} title={formatAbsolute(message.createdAt)}>
                  {formatDistanceToNow(new Date(message.createdAt), { addSuffix: true })}
                </time>
              </TableCell>
              <TableCell className={cn('font-medium', message.status === 'new' && 'font-semibold')}>
                {message.name}
              </TableCell>
              <TableCell>
                <a
                  href={`mailto:${message.email}`}
                  className="inline-flex min-h-11 items-center text-primary underline-offset-4 hover:underline"
                >
                  {message.email}
                </a>
              </TableCell>
              <TableCell className="min-w-64 max-w-md whitespace-normal">
                <MessagePreview
                  message={message}
                  expanded={expandedIds.has(message.id)}
                  onToggle={() => toggleExpanded(message.id)}
                />
              </TableCell>
              <TableCell>
                <Badge variant="outline">{SOURCE_LABELS[message.source]}</Badge>
              </TableCell>
              <TableCell>
                <Select
                  value={message.status}
                  onValueChange={(value) => {
                    if (isContactStatus(value) && value !== message.status) {
                      updateStatus.mutate({ id: message.id, status: value })
                    }
                  }}
                >
                  <SelectTrigger
                    className="w-[130px]"
                    aria-label={`Status for message from ${message.name}`}
                    data-testid={`status-select-${message.id}`}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CONTACT_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {STATUS_LABELS[status]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  )
}
