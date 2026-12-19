/**
 * Contact form limits and the honeypot field name, kept free of zod so the public landing's
 * client form can import them without pulling the schema library into the page bundle.
 * The server schema (`contactMessageSchema` in ./contact) uses the same values.
 */
export const CONTACT_LIMITS = {
  nameMax: 100,
  emailMax: 255,
  messageMin: 10,
  messageMax: 5000,
} as const

/** The honeypot field: hidden from people, so only bots fill it in */
export const CONTACT_HONEYPOT_FIELD = 'company'
