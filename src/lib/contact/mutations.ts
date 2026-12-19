import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import type { ContactSource } from '@/lib/validations/contact'

export interface CreateContactMessageInput {
  name: string
  email: string
  message: string
  source: ContactSource
  ipAddress: string | null
  userAgent: string | null
}

/**
 * Store a contact form message. Uses the service role client: visitors are
 * anonymous and the table only allows INSERT for service_role.
 * Throws when the insert fails, so the caller can report an error state.
 */
export async function createContactMessage(
  input: CreateContactMessageInput,
): Promise<{ id: string }> {
  const supabase = createServiceClient()

  const { data, error } = await supabase
    .from('contact_messages')
    .insert({
      name: input.name,
      email: input.email,
      message: input.message,
      source: input.source,
      ip_address: input.ipAddress,
      user_agent: input.userAgent,
    })
    .select('id')
    .single()

  if (error) throw error

  return { id: data.id }
}
