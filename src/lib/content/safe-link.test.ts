import { describe, it, expect } from 'vitest'
import { safeHttpsUrl, safeLinkHref } from './safe-link'

describe('safeLinkHref', () => {
  it.each([
    ['https://www.dxt-solutions.com/privacy', 'https://www.dxt-solutions.com/privacy'],
    ['/privacy', '/privacy'],
    ['/legal/terms#top', '/legal/terms#top'],
    ['  /privacy ', '/privacy'],
    // Same-site paths are hrefs, not redirect targets: non-ASCII and spaces are encoded, not refused
    ['/นโยบาย', '/%E0%B8%99%E0%B9%82%E0%B8%A2%E0%B8%9A%E0%B8%B2%E0%B8%A2'],
    ['/%E0%B8%99', '/%E0%B8%99'],
    ['/docs/a%20b.pdf', '/docs/a%20b.pdf'],
    ['/docs/a b.pdf', '/docs/a%20b.pdf'],
    ['/ค้นหา?q=ไทย#ส่วน', '/%E0%B8%84%E0%B9%89%E0%B8%99%E0%B8%AB%E0%B8%B2?q=%E0%B9%84%E0%B8%97%E0%B8%A2#%E0%B8%AA%E0%B9%88%E0%B8%A7%E0%B8%99'],
    ['/a/./b/../c', '/a/c'],
    ['https://x.example/นโยบาย', 'https://x.example/นโยบาย'],
  ])('accepts %j', (input, expected) => {
    expect(safeLinkHref(input)).toBe(expected)
  })

  it.each([
    ['', 'empty'],
    [null, 'null'],
    ['http://example.com', 'http'],
    ['javascript:alert(1)', 'javascript:'],
    ['data:text/html,x', 'data:'],
    ['mailto:a@b.c', 'mailto:'],
    ['privacy', 'a bare relative path'],
    ['//evil.com', 'protocol-relative'],
    ['/\\evil.com', 'slash backslash'],
    ['/\t/evil.com', 'a tab browsers strip (resolves to //evil.com)'],
    ['/\n/evil.com', 'a newline browsers strip'],
    ['/%2F%2Fevil.com', 'encoded double slash'],
    ['/%252F%252Fevil.com', 'double-encoded double slash'],
    ['/%5Cevil.com', 'encoded backslash'],
    ['/%09/evil.com', 'an encoded tab'],
    ['/..//evil.com', 'dot segments collapsing into //'],
    // the normalised href must meet the rule too: a removed dot segment brings an encoded slash to the front
    ['/./%2Fevil.com', "a '.' segment before an encoded slash (normalises to /%2Fevil.com = //evil.com)"],
    ['/x/../%2F%2Fevil.com', "a '..' segment before encoded slashes"],
    ['/%2e/%2F/evil.com', "an encoded '.' segment before an encoded slash"],
    ['/a\\b', 'a backslash anywhere'],
    ['/100%', 'malformed percent-encoding'],
    ['/\u0000x', 'a NUL'],
  ] as [string | null, string][])('rejects %j (%s)', (input) => {
    expect(safeLinkHref(input)).toBeNull()
  })
})

describe('safeHttpsUrl', () => {
  it('keeps https only', () => {
    expect(safeHttpsUrl('https://a.example')).toBe('https://a.example')
    expect(safeHttpsUrl('http://a.example')).toBeNull()
    expect(safeHttpsUrl('/path')).toBeNull()
    expect(safeHttpsUrl(null)).toBeNull()
  })
})
