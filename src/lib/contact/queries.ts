import 'server-only'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { toCamelCase } from '@/lib/utils/transform'
import {
  contactMessageRecordSchema,
  CONTACT_MESSAGES_LIST_LIMIT,
  type ContactMessage,
  type ContactStatus,
} from '@/lib/validations/contact'

/** Columns the admin inbox reads. ip_address and user_agent are left out on purpose. */
export const CONTACT_MESSAGE_SELECT_COLUMNS =
  'id, name, email, message, source, status, created_at, updated_at'

/**
 * List contact messages for the admin inbox, newest first, capped at
 * CONTACT_MESSAGES_LIST_LIMIT rows.
 * Uses the cookie-bound server client, so RLS limits reads to admins.
 */
export async function listContactMessages(status?: ContactStatus): Promise<ContactMessage[]> {
  const supabase = await createClient()

  let query = supabase.from('contact_messages').select(CONTACT_MESSAGE_SELECT_COLUMNS)
  if (status) {
    query = query.eq('status', status)
  }

  const { data, error } = await query
    .order('created_at', { ascending: false })
    .limit(CONTACT_MESSAGES_LIST_LIMIT)

  if (error) throw error

  return z
    .array(contactMessageRecordSchema)
    .parse(data.map((row) => toCamelCase<ContactMessage>(row)))
}
