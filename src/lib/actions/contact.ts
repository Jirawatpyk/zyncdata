'use server'

import 'server-only'
import { after } from 'next/server'
import { headers } from 'next/headers'
import {
  contactMessageSchema,
  stripControlChars,
  type ContactField,
  type ContactFieldErrorKey,
} from '@/lib/validations/contact'
import { CONTACT_HONEYPOT_FIELD } from '@/lib/validations/contact-limits'
import { contactFallbackLimiter, getContactRatelimit } from '@/lib/ratelimit/contact'
import { limitWithFallback } from '@/lib/ratelimit/safe-limit'
import { createContactMessage } from '@/lib/contact/mutations'
import {
  sendContactNotification,
  type ContactNotificationPayload,
} from '@/lib/notifications/contact'

export type ContactFieldErrors = Partial<Record<ContactField, ContactFieldErrorKey>>

export type ContactValues = Record<ContactField, string>

/**
 * Flat state for `useActionState`.
 * - `fieldErrors` holds error KEYS; the client maps them to CMS copy.
 * - `values` echoes what was sent, so the form can refill its fields (React
 *   resets a form after an action) and the sent card can say "Thanks, {name}".
 *   It never holds the honeypot or the IP address.
 *
 * Form contract: the form posts `name`, `email`, `message`, a hidden `source`
 * ('hero' | 'closing') and the hidden honeypot (`CONTACT_HONEYPOT_FIELD`). The initial
 * `{ status: 'idle' }` lives in the client, since a 'use server' file can only
 * export async functions.
 */
export type ContactState = {
  status: 'idle' | 'success' | 'invalid' | 'rateLimited' | 'error'
  fieldErrors?: ContactFieldErrors
  values?: ContactValues
}

const FIELDS: ContactField[] = ['name', 'email', 'message']

/** Stored request metadata is capped: headers are attacker-controlled */
const IP_MAX = 64
const USER_AGENT_MAX = 512

/**
 * FormData values are string | File | null: anything but a string reads as empty.
 * Control characters (NUL and the rest, but not tab or line breaks) are dropped
 * before anything else sees the value, so validation, the stored row and the
 * echoed values all agree, and Postgres never receives a NUL it would reject.
 */
function readString(formData: FormData, key: string): string {
  const value = formData.get(key)
  return typeof value === 'string' ? stripControlChars(value) : ''
}

function isContactField(key: PropertyKey | undefined): key is ContactField {
  return typeof key === 'string' && (FIELDS as string[]).includes(key)
}

function trimValues(values: ContactValues): ContactValues {
  return {
    name: values.name.trim(),
    email: values.email.trim(),
    message: values.message.trim(),
  }
}

function capped(value: string | null | undefined, max: number): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed.slice(0, max) : null
}

/**
 * The client IP: `x-real-ip` (set by the platform on Vercel) first, then the first
 * `x-forwarded-for` entry.
 *
 * DEPLOYMENT REQUIREMENT: both headers are client-controlled unless a proxy in front of the app
 * overwrites them. Vercel does (it sets `x-real-ip` and rewrites `x-forwarded-for` to the
 * connecting address). Self-hosting this app without such a proxy lets a sender rotate the
 * header and dodge the per-IP contact limit, so put it behind one that overwrites both.
 */
function clientIp(headerStore: Headers): string | null {
  return capped(headerStore.get('x-real-ip'), IP_MAX)
    ?? capped(headerStore.get('x-forwarded-for')?.split(',')[0], IP_MAX)
}

/** Send the admin email after the response, so a slow or failing email never affects the visitor */
function notifyLater(payload: ContactNotificationPayload): void {
  const send = () => sendContactNotification(payload).catch(() => { /* logged inside */ })
  try {
    after(send)
  } catch {
    // after() is only unavailable outside a request scope; send without waiting
    void send()
  }
}

export async function submitContactAction(
  _prevState: ContactState,
  formData: FormData,
): Promise<ContactState> {
  const values: ContactValues = {
    name: readString(formData, 'name'),
    email: readString(formData, 'email'),
    message: readString(formData, 'message'),
  }

  // 1. Validate first: a typo costs the visitor no rate-limit budget
  const parsed = contactMessageSchema.safeParse({
    ...values,
    [CONTACT_HONEYPOT_FIELD]: readString(formData, CONTACT_HONEYPOT_FIELD),
    source: readString(formData, 'source'),
  })

  if (!parsed.success) {
    const { issues } = parsed.error

    // 2. Honeypot: a bot filled the hidden field. Report success, store and send nothing.
    // Logged (without the visitor's details) so false positives can be noticed.
    if (issues.some((issue) => issue.path[0] === CONTACT_HONEYPOT_FIELD)) {
      console.warn('[contact] Honeypot filled in: message dropped')
      return { status: 'success', values: trimValues(values) }
    }

    const fieldErrors: ContactFieldErrors = {}
    for (const issue of issues) {
      const field = issue.path[0]
      // Checks run in order, so the first issue per field is the one to show
      if (isContactField(field) && !fieldErrors[field]) {
        fieldErrors[field] = issue.message as ContactFieldErrorKey
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      return { status: 'invalid', fieldErrors, values }
    }

    // Only `source` failed: the form itself is broken, nothing the visitor can fix
    console.error('[contact] Rejected message with an invalid source')
    return { status: 'error', values }
  }

  // 3. Rate limit valid messages by IP. When Upstash is down an in-process limiter stands in,
  // so this anonymous write-and-email endpoint never fails fully open.
  const headerStore = await headers()
  const ipAddress = clientIp(headerStore)
  const userAgent = capped(headerStore.get('user-agent'), USER_AGENT_MAX)
  const { success: allowed } = await limitWithFallback(
    getContactRatelimit,
    ipAddress ?? '127.0.0.1',
    contactFallbackLimiter,
  )
  if (!allowed) {
    return { status: 'rateLimited', values }
  }

  const { name, email, message, source } = parsed.data

  // 4. Store
  try {
    await createContactMessage({ name, email, message, source, ipAddress, userAgent })
  } catch (err) {
    // Supabase errors are plain objects with a message, not Error instances
    const reason = typeof err === 'object' && err !== null && 'message' in err
      ? String(err.message)
      : 'Unknown error'
    console.error('[contact] Failed to store message:', reason)
    return { status: 'error', values }
  }

  // 5. Email the admins, fire-and-forget: a failure here does not change success
  notifyLater({ name, email, message, source })

  return { status: 'success', values: { name, email, message } }
}
