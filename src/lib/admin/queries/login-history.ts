import { queryOptions } from '@tanstack/react-query'
import type { LoginEvent } from '@/lib/validations/user'
import { unwrapResponse } from './api-adapter'

export function loginHistoryQueryOptions(userId: string) {
  return queryOptions({
    queryKey: ['admin', 'users', userId, 'login-history'],
    queryFn: async () => {
      const res = await fetch(`/api/users/${userId}/login-history`)
      return unwrapResponse<LoginEvent[]>(res)
    },
    enabled: !!userId,
  })
}
