import { queryOptions } from '@tanstack/react-query'
import type { ContactMessage, ContactStatus } from '@/lib/validations/contact'
import { unwrapResponse } from './api-adapter'

/** Prefix shared by every inbox query, so one invalidation refreshes all of them */
export const CONTACT_MESSAGES_QUERY_KEY = ['admin', 'contact-messages'] as const

export function contactMessagesQueryOptions(status?: ContactStatus) {
  return queryOptions({
    queryKey: [...CONTACT_MESSAGES_QUERY_KEY, status ?? 'all'],
    queryFn: async () => {
      const url = status
        ? `/api/admin/contact-messages?status=${status}`
        : '/api/admin/contact-messages'
      const res = await fetch(url)
      return unwrapResponse<ContactMessage[]>(res)
    },
    staleTime: 30_000,
  })
}
