import type { ContactField, ContactFieldErrorKey } from '@/lib/validations/contact'
import type { ContactContent } from '@/lib/validations/content'
import { CONTACT_LIMITS } from '@/lib/validations/contact-limits'

/**
 * Client-side checks for the landing contact form. They mirror the server schema
 * (`contactMessageSchema`) so an invalid submit is stopped in the browser and never spends a
 * rate-limit token (the server action rate-limits before it validates). Messages are CMS copy
 * from `contact.form.errors`.
 */

export const CONTACT_FIELDS: readonly ContactField[] = ['name', 'email', 'message']

export type ContactErrorCopy = ContactContent['form']['errors']
export type FieldErrors = Partial<Record<ContactField, string>>

/** The comp's email check: something@domain.tld, no spaces (the server's zod check is the authority) */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/

/** The error copy for one field, or '' when the value is valid */
export function checkContactField(field: ContactField, raw: string, copy: ContactErrorCopy): string {
  const value = raw.trim()
  if (field === 'email') {
    if (!value) return copy.emailEmpty
    return value.length <= CONTACT_LIMITS.emailMax && EMAIL_PATTERN.test(value) ? '' : copy.emailFormat
  }
  if (field === 'name') {
    return value && value.length <= CONTACT_LIMITS.nameMax ? '' : copy.name
  }
  return value.length >= CONTACT_LIMITS.messageMin && value.length <= CONTACT_LIMITS.messageMax ? '' : copy.message
}

/** Check every field; the result holds only the invalid ones */
export function checkContactFields(values: Record<ContactField, string>, copy: ContactErrorCopy): FieldErrors {
  const errors: FieldErrors = {}
  for (const field of CONTACT_FIELDS) {
    const message = checkContactField(field, values[field], copy)
    if (message) errors[field] = message
  }
  return errors
}

/**
 * Server error KEY -> CMS copy: required -> name / emailEmpty / message; invalidEmail ->
 * emailFormat; tooShort -> message; tooLong -> that field's own copy.
 */
export function contactErrorCopy(field: ContactField, key: ContactFieldErrorKey, copy: ContactErrorCopy): string {
  if (field === 'email') return key === 'required' ? copy.emailEmpty : copy.emailFormat
  return field === 'name' ? copy.name : copy.message
}

/** Map the action's `fieldErrors` (keys) to CMS copy */
export function mapServerFieldErrors(
  fieldErrors: Partial<Record<ContactField, ContactFieldErrorKey>> | undefined,
  copy: ContactErrorCopy,
): FieldErrors {
  const errors: FieldErrors = {}
  for (const field of CONTACT_FIELDS) {
    const key = fieldErrors?.[field]
    if (key) errors[field] = contactErrorCopy(field, key, copy)
  }
  return errors
}

/** The first invalid field in form order, if any */
export function firstInvalidField(errors: FieldErrors): ContactField | undefined {
  return CONTACT_FIELDS.find((field) => !!errors[field])
}
