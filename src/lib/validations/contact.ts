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
