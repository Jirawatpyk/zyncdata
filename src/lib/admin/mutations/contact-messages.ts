import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { unwrapResponse } from '@/lib/admin/queries/api-adapter'
import { CONTACT_MESSAGES_QUERY_KEY } from '@/lib/admin/queries/contact-messages'
import type { ContactMessage, ContactStatus } from '@/lib/validations/contact'

export interface UpdateContactMessageStatusVariables {
  id: string
  status: ContactStatus
}

interface UpdateContactMessageStatusContext {
  previous: Array<[readonly unknown[], ContactMessage[] | undefined]>
}

/**
 * Change a message's inbox status. The list updates optimistically and rolls
 * back if the request fails.
 */
export function useUpdateContactMessageStatus() {
  const queryClient = useQueryClient()

  return useMutation<
    ContactMessage,
    Error,
    UpdateContactMessageStatusVariables,
    UpdateContactMessageStatusContext
  >({
    mutationFn: async ({ id, status }) => {
      const res = await fetch(`/api/admin/contact-messages/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      return unwrapResponse<ContactMessage>(res)
    },

    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: CONTACT_MESSAGES_QUERY_KEY })

      const previous = queryClient.getQueriesData<ContactMessage[]>({
        queryKey: CONTACT_MESSAGES_QUERY_KEY,
      })

      queryClient.setQueriesData<ContactMessage[]>({ queryKey: CONTACT_MESSAGES_QUERY_KEY }, (old) =>
        old?.map((m) => (m.id === id ? { ...m, status } : m)),
      )

      return { previous }
    },

    onError: (_error, _variables, context) => {
      context?.previous.forEach(([queryKey, data]) => {
        queryClient.setQueryData(queryKey, data)
      })
      toast.error('Failed to update message status')
    },

    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: CONTACT_MESSAGES_QUERY_KEY })
    },
  })
}
