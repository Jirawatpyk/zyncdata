import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { toCamelCase } from '@/lib/utils/transform'
import { CONTACT_MESSAGE_SELECT_COLUMNS } from '@/lib/contact/queries'
import {
  contactMessageRecordSchema,
  type ContactMessage,
  type ContactSource,
  type ContactStatus,
} from '@/lib/validations/contact'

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

/**
 * Change a message's inbox status. Uses the cookie-bound server client, so RLS
 * only lets admins update. Returns null when no row was updated (unknown id,
 * or RLS hid the row), so the caller can answer 404.
 */
export async function updateContactMessageStatus(
  id: string,
  status: ContactStatus,
): Promise<ContactMessage | null> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('contact_messages')
    .update({ status })
    .eq('id', id)
    .select(CONTACT_MESSAGE_SELECT_COLUMNS)
    .maybeSingle()

  if (error) throw error
  if (!data) return null

  return contactMessageRecordSchema.parse(toCamelCase<ContactMessage>(data))
}
