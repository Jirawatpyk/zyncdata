import { describe, it, expect } from 'vitest'
import {
  contactMessageSchema,
  contactMessageRecordSchema,
  contactMessageIdSchema,
  updateContactMessageStatusSchema,
  CONTACT_STATUSES,
  stripControlChars,
  type ContactMessageInput,
} from './contact'
import { CONTACT_HONEYPOT_FIELD, CONTACT_LIMITS } from './contact-limits'

const valid: ContactMessageInput = {
  name: 'Somchai',
  email: 'somchai@example.com',
  message: 'We need access for our finance team.',
  dx_hp_7f3: '',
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
    const result = contactMessageSchema.parse({ ...valid, dx_hp_7f3: undefined })
    expect(result.dx_hp_7f3).toBe('')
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
    it('rejects a filled-in honeypot field', () => {
      expect(firstIssue({ ...valid, dx_hp_7f3: 'x' }, 'dx_hp_7f3')).toBe('honeypot')
    })

    it('is not named like a field autofill or a password manager fills in', () => {
      expect(CONTACT_HONEYPOT_FIELD).not.toMatch(/company|organi[sz]ation|org|website|url|fax|phone|tel|name|mail|address|zip|postal|city|country/i)
    })
  })

  describe('source', () => {
    it.each(['', 'footer', undefined])('rejects %j', (source) => {
      expect(contactMessageSchema.safeParse({ ...valid, source }).success).toBe(false)
    })
  })
})

describe('contactMessageRecordSchema', () => {
  const record = {
    id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    name: 'Somchai',
    email: 'somchai@example.com',
    message: 'Hello there, I would like a demo.',
    source: 'hero',
    status: 'new',
    createdAt: '2026-12-19T08:00:00+00:00',
    updatedAt: '2026-12-19T08:00:00+00:00',
  }

  it('accepts a stored message with a PostgREST timestamp offset', () => {
    expect(contactMessageRecordSchema.parse(record)).toEqual(record)
  })

  it('rejects an unknown status', () => {
    expect(contactMessageRecordSchema.safeParse({ ...record, status: 'spam' }).success).toBe(false)
  })

  it('rejects an unknown source', () => {
    expect(contactMessageRecordSchema.safeParse({ ...record, source: 'footer' }).success).toBe(false)
  })

  it('strips columns the inbox does not use', () => {
    const parsed = contactMessageRecordSchema.parse({ ...record, ipAddress: '1.2.3.4' })
    expect(parsed).not.toHaveProperty('ipAddress')
  })
})

describe('updateContactMessageStatusSchema', () => {
  it.each(CONTACT_STATUSES)('accepts status %s', (status) => {
    expect(updateContactMessageStatusSchema.parse({ status })).toEqual({ status })
  })

  it('rejects an unknown status with a readable message', () => {
    const result = updateContactMessageStatusSchema.safeParse({ status: 'deleted' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toBe('Status must be new, read or archived')
  })

  it('rejects a missing status', () => {
    expect(updateContactMessageStatusSchema.safeParse({}).success).toBe(false)
  })
})

describe('contactMessageIdSchema', () => {
  it('accepts a uuid', () => {
    expect(contactMessageIdSchema.safeParse('f47ac10b-58cc-4372-a567-0e02b2c3d479').success).toBe(true)
  })

  it('rejects a non-uuid', () => {
    const result = contactMessageIdSchema.safeParse('not-a-uuid')
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toBe('Invalid message id')
  })
})

describe('stripControlChars', () => {
  it('removes NUL, other C0 controls and DEL', () => {
    expect(stripControlChars('a\u0000b\u0001c\u001Fd\u007Fe\u000Bf\u000Cg')).toBe('abcdefg')
  })

  it('keeps tab, line feed and carriage return', () => {
    expect(stripControlChars('a\tb\nc\r\nd')).toBe('a\tb\nc\r\nd')
  })

  it('leaves ordinary and non-ASCII text alone', () => {
    expect(stripControlChars('สวัสดี Somchai 👋')).toBe('สวัสดี Somchai 👋')
  })
})
