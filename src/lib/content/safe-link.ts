/**
 * The one rule for CMS-entered link URLs (footer links, the privacy link, the admin preview):
 * an `https:` URL, or a path on this site. Returns the href to render, or null for anything else
 * (`http:`, `javascript:`, `data:`, `mailto:`, a bare relative path, `//host`, `/\host`, ...).
 *
 * Same-site paths follow an href rule, not the redirect rule of `safeNextPath` (which must also
 * keep non-ASCII and encoded whitespace out of a Location header). A path is accepted when:
 * - it starts with a single '/' (never '//' or '/\'),
 * - the raw value holds no control character (a tab or newline that browsers strip while parsing
 *   would turn '/\t/evil.com' into '//evil.com') and no backslash (browsers read it as '/'),
 * - none of its percent-decoded forms starts with '//' or holds a control character or backslash,
 * - and it resolves to this origin with a path that does not start with '//'.
 * Non-ASCII characters and spaces are allowed and come back percent-encoded ('/นโยบาย' and
 * '/docs/a%20b.pdf' are fine), the same as an absolute https URL holding them.
 *
 * Isomorphic (no 'server-only'): the editors read it to validate inline.
 */
export function safeLinkHref(url: string | null | undefined): string | null {
  const value = url?.trim()
  if (!value) return null
  if (value.startsWith('/')) return safeSitePath(value)
  try {
    return new URL(value).protocol === 'https:' ? value : null
  } catch {
    return null
  }
}

/** An `https:` URL (pillar links, theme assets); null for anything else */
export function safeHttpsUrl(url: string | null | undefined): string | null {
  const value = url?.trim()
  if (!value) return null
  try {
    return new URL(value).protocol === 'https:' ? value : null
  } catch {
    return null
  }
}

const MAX_PATH_LENGTH = 2048
/** Percent-decoding rounds checked; a value still changing after this many is rejected */
const MAX_DECODES = 3
const CONTROL_OR_BACKSLASH = /[\u0000-\u001f\u007f-\u009f\\]/
const PROBE_ORIGIN = 'https://site.invalid'

function isSafePathForm(value: string): boolean {
  return value.startsWith('/') && !value.startsWith('//') && !CONTROL_OR_BACKSLASH.test(value)
}

/** The value and each of its percent-decoded forms pass isSafePathForm (see safeLinkHref) */
function decodedFormsSafe(value: string): boolean {
  let form = value
  for (let round = 0; ; round++) {
    if (!isSafePathForm(form)) return false
    let decoded: string
    try {
      decoded = decodeURIComponent(form)
    } catch {
      return false // malformed percent-encoding
    }
    if (decoded === form) return true
    if (round === MAX_DECODES) return false // still encoded after the cap: nested encoding
    form = decoded
  }
}

/** A same-site path as an encoded href ('/x?y#z'), or null when it is not one (see safeLinkHref) */
function safeSitePath(value: string): string | null {
  if (value.length > MAX_PATH_LENGTH || !decodedFormsSafe(value)) return null
  let u: URL
  try {
    u = new URL(value, PROBE_ORIGIN)
  } catch {
    return null
  }
  // dot segments can collapse into a leading '//' ('/..//evil.com' resolves to '//evil.com')
  if (u.origin !== PROBE_ORIGIN || u.pathname.startsWith('//')) return null
  const href = `${u.pathname}${u.search}${u.hash}`
  // The returned href must meet the same rule: removing a dot segment can bring an encoded slash
  // to the front ('/./%2Fevil.com' -> '/%2Fevil.com', which decodes to '//evil.com')
  return decodedFormsSafe(href) ? href : null
}
