import { describe, it, expect } from 'vitest'
import { CONTACT_CONTENT_DEFAULTS } from '@/lib/validations/content'
import {
  checkContactField,
  checkContactFields,
  contactErrorCopy,
  firstInvalidField,
  mapServerFieldErrors,
} from './contact-validation'

const E = CONTACT_CONTENT_DEFAULTS.form.errors

describe('checkContactField', () => {
  it('requires a name of at most 100 characters', () => {
    expect(checkContactField('name', '  ', E)).toBe(E.name)
    expect(checkContactField('name', 'Ann', E)).toBe('')
    expect(checkContactField('name', 'a'.repeat(100), E)).toBe('')
    expect(checkContactField('name', 'a'.repeat(101), E)).toBe(E.name)
  })

  it('tells an empty email from a malformed one', () => {
    expect(checkContactField('email', '', E)).toBe(E.emailEmpty)
    expect(checkContactField('email', 'ann', E)).toBe(E.emailFormat)
    expect(checkContactField('email', 'ann@example', E)).toBe(E.emailFormat)
    expect(checkContactField('email', 'an n@example.com', E)).toBe(E.emailFormat)
    expect(checkContactField('email', ' ann@example.co.th ', E)).toBe('')
    expect(checkContactField('email', `${'a'.repeat(251)}@b.co`, E)).toBe(E.emailFormat)
  })

  it('requires a message of 10 to 5000 characters (trimmed)', () => {
    expect(checkContactField('message', '', E)).toBe(E.message)
    expect(checkContactField('message', '  123456789  ', E)).toBe(E.message)
    expect(checkContactField('message', '1234567890', E)).toBe('')
    expect(checkContactField('message', 'a'.repeat(5001), E)).toBe(E.message)
  })
})

describe('checkContactFields / firstInvalidField', () => {
  it('returns only the invalid fields, in form order', () => {
    const errors = checkContactFields({ name: 'Ann', email: '', message: 'short' }, E)
    expect(errors).toEqual({ email: E.emailEmpty, message: E.message })
    expect(firstInvalidField(errors)).toBe('email')
    expect(firstInvalidField({})).toBeUndefined()
  })
})

describe('server error keys', () => {
  it('maps each key to the field copy', () => {
    expect(contactErrorCopy('name', 'required', E)).toBe(E.name)
    expect(contactErrorCopy('name', 'tooLong', E)).toBe(E.name)
    expect(contactErrorCopy('email', 'required', E)).toBe(E.emailEmpty)
    expect(contactErrorCopy('email', 'invalidEmail', E)).toBe(E.emailFormat)
    expect(contactErrorCopy('email', 'tooLong', E)).toBe(E.emailFormat)
    expect(contactErrorCopy('message', 'required', E)).toBe(E.message)
    expect(contactErrorCopy('message', 'tooShort', E)).toBe(E.message)
    expect(contactErrorCopy('message', 'tooLong', E)).toBe(E.message)
  })

  it('maps a fieldErrors object, ignoring missing fields', () => {
    expect(mapServerFieldErrors({ email: 'invalidEmail' }, E)).toEqual({ email: E.emailFormat })
    expect(mapServerFieldErrors(undefined, E)).toEqual({})
  })
})
