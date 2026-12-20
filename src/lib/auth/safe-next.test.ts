import { describe, expect, it } from 'vitest'
import { DEFAULT_AFTER_LOGIN, safeNextPath, withNextParam } from './safe-next'

describe('safeNextPath', () => {
  it.each([
    '/',
    '/admin',
    '/admin/systems?tab=all',
    '/#sy-20000000-0000-4000-8000-000000000001',
    '/%23sy-abc',
    '/coming-soon?system=SLS',
    '/a/b#frag',
    // non-ASCII arrives percent-encoded: same-origin, and safe in a Location header
    '/%C3%A9',
    '/%E2%88%95%E2%88%95evil.com',
    '/%EF%BC%8F%EF%BC%8Fevil.com',
  ])('accepts the same-origin path %j and returns it unchanged', (input) => {
    expect(safeNextPath(input)).toBe(input)
  })

  describe('guardrails: rejects every unsafe form', () => {
    it.each([
      // not a string / empty / too long
      [undefined, 'undefined'],
      [null, 'null'],
      [42, 'a number'],
      [['/admin'], 'an array'],
      ['', 'empty'],
      ['/' + 'a'.repeat(2048), 'over the length cap'],
      // protocol-relative and backslash tricks
      ['//evil.com', 'protocol-relative'],
      ['///evil.com', 'triple slash'],
      ['/\\evil.com', 'slash backslash'],
      ['\\\\evil.com', 'double backslash'],
      ['/admin\\..\\x', 'a backslash anywhere'],
      // absolute URLs and schemes
      ['https://evil.com', 'an absolute URL'],
      ['http://evil.com/admin', 'an absolute http URL'],
      ['javascript:alert(1)', 'a javascript: URL'],
      ['data:text/html,x', 'a data: URL'],
      ['evil.com', 'no leading slash'],
      ['admin', 'a relative path without slash'],
      ['#sy-1', 'a bare fragment'],
      ['?next=/admin', 'a bare query'],
      // dot segments that collapse into a leading '//'
      ['/..//evil.com', 'dot-dot then double slash'],
      ['/.//evil.com', 'dot then double slash'],
      ['/a/..//evil.com', 'a segment undone into double slash'],
      ['/%2e%2e//evil.com', 'encoded dot-dot then double slash'],
      ['/%2E%2E%2F%2Fevil.com', 'fully encoded dot-dot double slash'],
      // whitespace and control characters
      [' /admin', 'leading space'],
      ['/admin page', 'a space'],
      ['/\t/evil.com', 'a tab'],
      ['/\n/evil.com', 'a newline'],
      ['/\r\n//evil.com', 'CRLF'],
      ['/\u0000admin', 'NUL'],
      ['/\u007fadmin', 'DEL'],
      ['/\u2028/evil.com', 'a line separator'],
      // raw non-ASCII (a Location header above U+00FF makes Node answer 500)
      ['/\u2215\u2215evil.com', 'division slashes (U+2215)'],
      ['/\uff0f\uff0fevil.com', 'fullwidth solidus (U+FF0F)'],
      ['/\u00e9', 'a raw Latin-1 letter'],
      ['/\u00a0admin', 'a no-break space'],
      // encoded variants
      ['/%2F/evil.com', 'encoded second slash'],
      ['%2F%2Fevil.com', 'encoded double slash'],
      ['/%2f%2fevil.com', 'lower-case encoded slashes (decodes to ///)'],
      ['/%5Cevil.com', 'encoded backslash'],
      ['/%5cevil.com', 'lower-case encoded backslash'],
      ['/%09/evil.com', 'encoded tab'],
      ['/%0A/evil.com', 'encoded newline'],
      ['/%00', 'encoded NUL'],
      ['/%20', 'encoded space'],
      ['/coming-soon?system=Project%20V', 'encoded whitespace in the query (conservative)'],
      ['/%252F%252Fevil.com', 'double-encoded double slash'],
      ['/%255Cevil.com', 'double-encoded backslash'],
      ['/%25252F%25252Fevil.com', 'triple-encoded double slash'],
      ['/%2525252Fx', 'still encoded after the decode cap'],
      ['%68ttps://evil.com', 'encoded scheme letters'],
      ['/%E0%A4%A', 'malformed percent-encoding'],
      ['/%', 'a lone percent sign'],
    ] as [unknown, string][])('rejects %j (%s)', (input) => {
      expect(safeNextPath(input)).toBeNull()
    })
  })
})

describe('withNextParam', () => {
  it('appends a safe next, encoded', () => {
    expect(withNextParam('/auth/mfa-verify', '/#sy-1')).toBe('/auth/mfa-verify?next=%2F%23sy-1')
  })

  it('uses & when the path already has a query', () => {
    expect(withNextParam('/auth/login?error=x', '/admin')).toBe('/auth/login?error=x&next=%2Fadmin')
  })

  it('leaves the path alone without a next or with an unsafe one', () => {
    expect(withNextParam('/auth/mfa-enroll', null)).toBe('/auth/mfa-enroll')
    expect(withNextParam('/auth/mfa-enroll', undefined)).toBe('/auth/mfa-enroll')
    expect(withNextParam('/auth/mfa-enroll', '//evil.com')).toBe('/auth/mfa-enroll')
  })

  it('keeps the default destination', () => {
    expect(DEFAULT_AFTER_LOGIN).toBe('/admin')
  })
})
