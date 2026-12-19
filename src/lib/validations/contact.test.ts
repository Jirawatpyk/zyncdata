import { describe, it, expect } from 'vitest'
import { contactMessageSchema, CONTACT_LIMITS, type ContactMessageInput } from './contact'

const valid: ContactMessageInput = {
  name: 'Somchai',
  email: 'somchai@example.com',
  message: 'We need access for our finance team.',
  company: '',
  source: 'hero',
}

function firstIssue(input: Record<string, unknown>, field: string): string | undefined {
  const result = contactMessageSchema.safeParse(input)
  if (result.success) return undefined
  return result.error.issues.find((i) => i.path[0] === field)?.message
}

describe('contactMessageSchema', () => {
  it('accepts a valid message from the hero form', () => {
    const result = contactMessageSchema.safeParse(valid)
    expect(result.success).toBe(true)
  })

  it('accepts the closing form as a source', () => {
    const result = contactMessageSchema.safeParse({ ...valid, source: 'closing' })
    expect(result.success).toBe(true)
  })

  it('trims name, email and message', () => {
    const result = contactMessageSchema.parse({
      ...valid,
      name: '  Somchai  ',
      email: '  somchai@example.com ',
      message: '\n  We need access for our finance team.  \n',
    })
    expect(result.name).toBe('Somchai')
    expect(result.email).toBe('somchai@example.com')
    expect(result.message).toBe('We need access for our finance team.')
  })

  it('defaults a missing honeypot to an empty string', () => {
    const result = contactMessageSchema.parse({ ...valid, company: undefined })
    expect(result.company).toBe('')
  })

  describe('name', () => {
    it.each(['', '   ', '\n\t'])('reports "required" for %j', (name) => {
      expect(firstIssue({ ...valid, name }, 'name')).toBe('required')
    })

    it('accepts exactly the maximum length', () => {
      const name = 'a'.repeat(CONTACT_LIMITS.nameMax)
      expect(contactMessageSchema.safeParse({ ...valid, name }).success).toBe(true)
    })

    it('reports "tooLong" past the maximum', () => {
      const name = 'a'.repeat(CONTACT_LIMITS.nameMax + 1)
      expect(firstIssue({ ...valid, name }, 'name')).toBe('tooLong')
    })

    it('measures length after trimming', () => {
      const name = `  ${'a'.repeat(CONTACT_LIMITS.nameMax)}  `
      expect(contactMessageSchema.safeParse({ ...valid, name }).success).toBe(true)
    })
  })

  describe('email', () => {
    it.each(['', '   '])('reports "required" (not "invalidEmail") for %j', (email) => {
      expect(firstIssue({ ...valid, email }, 'email')).toBe('required')
    })

    it.each(['not-an-email', 'name@', '@example.com', 'name@example'])(
      'reports "invalidEmail" for %j',
      (email) => {
        expect(firstIssue({ ...valid, email }, 'email')).toBe('invalidEmail')
      },
    )

    it('reports "tooLong" past 255 characters', () => {
      const email = `${'a'.repeat(250)}@example.com`
      expect(firstIssue({ ...valid, email }, 'email')).toBe('tooLong')
    })
  })

  describe('message', () => {
    it.each(['', '    '])('reports "required" (not "tooShort") for %j', (message) => {
      expect(firstIssue({ ...valid, message }, 'message')).toBe('required')
    })

    it('reports "tooShort" under the minimum', () => {
      expect(firstIssue({ ...valid, message: 'Too short' }, 'message')).toBe('tooShort')
    })

    it('reports "tooShort" when padding only reaches the minimum', () => {
      expect(firstIssue({ ...valid, message: '   short   ' }, 'message')).toBe('tooShort')
    })

    it('accepts exactly the minimum and maximum lengths', () => {
      expect(
        contactMessageSchema.safeParse({ ...valid, message: 'a'.repeat(CONTACT_LIMITS.messageMin) }).success,
      ).toBe(true)
      expect(
        contactMessageSchema.safeParse({ ...valid, message: 'a'.repeat(CONTACT_LIMITS.messageMax) }).success,
      ).toBe(true)
    })

    it('reports "tooLong" past the maximum', () => {
      const message = 'a'.repeat(CONTACT_LIMITS.messageMax + 1)
      expect(firstIssue({ ...valid, message }, 'message')).toBe('tooLong')
    })
  })

  describe('honeypot', () => {
    it('rejects a filled-in company field', () => {
      expect(firstIssue({ ...valid, company: 'Acme Corp' }, 'company')).toBe('honeypot')
    })
  })

  describe('source', () => {
    it.each(['', 'footer', undefined])('rejects %j', (source) => {
      expect(contactMessageSchema.safeParse({ ...valid, source }).success).toBe(false)
    })
  })
})
