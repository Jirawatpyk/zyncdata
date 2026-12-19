import { z } from 'zod'

/**
 * Landing page contact form.
 *
 * Error messages are KEYS, not copy: the client maps each key to the
 * CMS-editable text in `contact.form.errors`. Within a field the checks run in
 * order, so the first issue is the one to show ('required' before 'tooShort'
 * or 'invalidEmail').
 */
export const CONTACT_FIELD_ERROR_KEYS = ['required', 'invalidEmail', 'tooShort', 'tooLong'] as const
export type ContactFieldErrorKey = (typeof CONTACT_FIELD_ERROR_KEYS)[number]

export const CONTACT_SOURCES = ['hero', 'closing'] as const
export type ContactSource = (typeof CONTACT_SOURCES)[number]

export const CONTACT_LIMITS = {
  nameMax: 100,
  emailMax: 255,
  messageMin: 10,
  messageMax: 5000,
} as const

/**
 * Drop C0 control characters (NUL included) and DEL, keeping tab, LF and CR.
 * Postgres TEXT rejects NUL, so without this a pasted NUL would make the
 * insert fail with a generic error for text the visitor cannot see.
 */
export function stripControlChars(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
}

/** The honeypot field: hidden from people, so only bots fill it in */
export const CONTACT_HONEYPOT_FIELD = 'company'

export const contactMessageSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'required')
    .max(CONTACT_LIMITS.nameMax, 'tooLong'),
  email: z
    .string()
    .trim()
    .min(1, 'required')
    .max(CONTACT_LIMITS.emailMax, 'tooLong')
    .email('invalidEmail'),
  message: z
    .string()
    .trim()
    .min(1, 'required')
    .min(CONTACT_LIMITS.messageMin, 'tooShort')
    .max(CONTACT_LIMITS.messageMax, 'tooLong'),
  [CONTACT_HONEYPOT_FIELD]: z.string().max(0, 'honeypot').default(''),
  source: z.enum(CONTACT_SOURCES),
})

export type ContactMessageInput = z.input<typeof contactMessageSchema>
export type ContactMessageData = z.infer<typeof contactMessageSchema>
export type ContactField = 'name' | 'email' | 'message'

// ── Admin inbox ─────────────────────────────────────────────────────

export const CONTACT_STATUSES = ['new', 'read', 'archived'] as const
export type ContactStatus = (typeof CONTACT_STATUSES)[number]

/**
 * Most messages the inbox loads at once (newest first). A cap keeps a spam
 * flood from making the API return, and the table render, every row.
 */
export const CONTACT_MESSAGES_LIST_LIMIT = 500

/**
 * A stored contact message as the admin inbox sees it (camelCase app shape).
 * The IP address and user agent stay in the database: the inbox does not
 * need them, so they are never selected or sent to the browser.
 */
export const contactMessageRecordSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string(),
  message: z.string(),
  source: z.enum(CONTACT_SOURCES),
  status: z.enum(CONTACT_STATUSES),
  createdAt: z.string(),
  updatedAt: z.string(),
})

export type ContactMessage = z.infer<typeof contactMessageRecordSchema>

/** One inbox status, e.g. the GET ?status filter */
export const contactStatusSchema = z.enum(CONTACT_STATUSES, {
  message: 'Status must be new, read or archived',
})

/** Body of PATCH /api/admin/contact-messages/[id] */
export const updateContactMessageStatusSchema = z.object({
  status: contactStatusSchema,
})

export type UpdateContactMessageStatusInput = z.infer<typeof updateContactMessageStatusSchema>

export const contactMessageIdSchema = z.string().uuid({ message: 'Invalid message id' })
