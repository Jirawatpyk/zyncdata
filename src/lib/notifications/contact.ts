import 'server-only'

import { createServiceClient } from '@/lib/supabase/service'
import { createResendClient, escapeHtml, FROM_ADDRESS } from '@/lib/health/notifications'
import type { ContactSource } from '@/lib/validations/contact'

export interface ContactNotificationPayload {
  name: string
  email: string
  message: string
  source: ContactSource
}

const SUBJECT_NAME_MAX = 60

const INBOX_URL = process.env.NEXT_PUBLIC_SITE_URL
  ? `${process.env.NEXT_PUBLIC_SITE_URL}/admin/messages`
  : 'https://zyncdata.app/admin/messages'

const SOURCE_LABELS: Record<ContactSource, string> = {
  hero: 'Hero form',
  closing: 'Closing form',
}

/**
 * Make user text safe for a one-line header: drop control characters
 * (CR, LF, tab and the rest), collapse whitespace and cap the length.
 */
function toHeaderText(text: string, max: number): string {
  const oneLine = text.replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim()
  return oneLine.length > max ? `${oneLine.slice(0, max - 1)}…` : oneLine
}

export function buildContactSubject(name: string): string {
  const safeName = toHeaderText(name, SUBJECT_NAME_MAX)
  return safeName ? `[Contact] New message from ${safeName}` : '[Contact] New message'
}

export function buildContactHtml(payload: ContactNotificationPayload): string {
  const messageHtml = escapeHtml(payload.message).replace(/\r\n|\r|\n/g, '<br>')

  return `
    <div style="font-family: sans-serif; max-width: 600px;">
      <h2 style="color: #1B2329;">New contact message</h2>
      <table style="width: 100%; border-collapse: collapse;">
        <tr><td style="padding: 8px; font-weight: bold;">Name:</td><td style="padding: 8px;">${escapeHtml(payload.name)}</td></tr>
        <tr><td style="padding: 8px; font-weight: bold;">Email:</td><td style="padding: 8px;">${escapeHtml(payload.email)}</td></tr>
        <tr><td style="padding: 8px; font-weight: bold;">Sent from:</td><td style="padding: 8px;">${escapeHtml(SOURCE_LABELS[payload.source])}</td></tr>
      </table>
      <p style="margin: 16px 8px 0; font-weight: bold;">Message:</p>
      <p style="margin: 8px; white-space: normal;">${messageHtml}</p>
      <p style="margin-top: 16px;">
        <a href="${escapeHtml(INBOX_URL)}" style="background: #1B2329; color: white; padding: 10px 20px; text-decoration: none; border-radius: 4px;">Open the inbox</a>
      </p>
      <p style="margin-top: 16px; color: #3B4A52; font-size: 13px;">Reply to this email to answer ${escapeHtml(payload.name)} directly.</p>
    </div>
  `
}

export function buildContactText(payload: ContactNotificationPayload): string {
  return [
    'New contact message',
    '',
    `Name: ${toHeaderText(payload.name, 200)}`,
    `Email: ${payload.email}`,
    `Sent from: ${SOURCE_LABELS[payload.source]}`,
    '',
    payload.message,
    '',
    `Open the inbox: ${INBOX_URL}`,
  ].join('\n')
}

async function getRecipients(
  supabase: ReturnType<typeof createServiceClient>,
): Promise<string[]> {
  const { data, error } = await supabase
    .from('notification_settings')
    .select('notification_emails')
    .limit(1)
    .maybeSingle()

  if (error) {
    console.error('[notifications] Failed to fetch notification settings:', error.message)
    return []
  }

  return data?.notification_emails ?? []
}

/**
 * Email a new contact message to the admins in
 * `notification_settings.notification_emails`, with Reply-To set to the
 * sender. Never throws: the message is already stored, so a failed email
 * must not change what the visitor sees. Logs never include the message,
 * the sender's name or their email.
 */
export async function sendContactNotification(
  payload: ContactNotificationPayload,
  client?: ReturnType<typeof createServiceClient>,
): Promise<void> {
  try {
    const resend = createResendClient()
    if (!resend) return

    const supabase = client ?? createServiceClient()
    const recipients = await getRecipients(supabase)

    if (recipients.length === 0) {
      console.info('[notifications] Contact notification skipped (no recipients)')
      return
    }

    const { error } = await resend.emails.send({
      from: FROM_ADDRESS,
      to: recipients,
      replyTo: payload.email,
      subject: buildContactSubject(payload.name),
      html: buildContactHtml(payload),
      text: buildContactText(payload),
    })

    if (error) {
      console.error('[notifications] Contact notification failed:', error.message)
      return
    }

    console.info('[notifications] Contact notification sent')
  } catch (err) {
    console.error(
      '[notifications] Contact notification failed:',
      err instanceof Error ? err.message : 'Unknown error',
    )
  }
}
