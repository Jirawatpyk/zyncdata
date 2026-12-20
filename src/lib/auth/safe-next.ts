/**
 * The one check for `?next=` return targets (login, the auth callback and the MFA hop).
 *
 * Only a same-origin relative path is accepted: it starts with a single '/', and neither it nor
 * any of its percent-decoded forms starts with '//' or '/\', holds a backslash, whitespace or a
 * control character, or resolves to another origin or (through dot segments) to a path starting
 * with '//'. The value as given must be printable ASCII (non-ASCII characters arrive
 * percent-encoded): it goes into a Location header as is, and Node rejects a header holding a
 * character above U+00FF with a 500. Query strings and fragments are allowed ('/#sy-<id>' is how a signed-out system card
 * returns to its card).
 *
 * Isomorphic on purpose (no 'server-only'): LoginForm reads it too, but the server checks
 * (loginAction, the callback route, the MFA pages) are the ones that count.
 */

/** Where a sign-in goes when there is no (valid) next */
export const DEFAULT_AFTER_LOGIN = '/admin'

const MAX_LENGTH = 2048
/** Percent-decoding rounds checked; a value still changing after this many is rejected */
const MAX_DECODES = 3
const UNSAFE_CHARS = /[\s\u0000-\u001f\u007f-\u009f\\]/
/** Anything outside printable ASCII ('!'..'~') in the raw value */
const NOT_PRINTABLE_ASCII = /[^\x21-\x7e]/
const PROBE_ORIGIN = 'http://next.invalid'

function isSafeForm(value: string): boolean {
  if (!value.startsWith('/')) return false
  if (value.startsWith('//')) return false
  if (UNSAFE_CHARS.test(value)) return false
  try {
    const u = new URL(value, PROBE_ORIGIN)
    // dot segments can collapse into a leading '//' ('/..//evil.com' resolves to '//evil.com')
    return u.origin === PROBE_ORIGIN && !u.pathname.startsWith('//')
  } catch {
    return false
  }
}

/**
 * `input` when it is a safe same-origin relative path, else null. The value comes back as given
 * (not decoded), so its encoding survives the redirect.
 */
export function safeNextPath(input: unknown): string | null {
  if (typeof input !== 'string' || input.length === 0 || input.length > MAX_LENGTH) return null
  if (NOT_PRINTABLE_ASCII.test(input)) return null
  let value = input
  for (let round = 0; ; round++) {
    if (!isSafeForm(value)) return null
    let decoded: string
    try {
      decoded = decodeURIComponent(value)
    } catch {
      return null // malformed percent-encoding
    }
    if (decoded === value) return input
    if (round === MAX_DECODES) return null // still encoded after the cap: nested encoding
    value = decoded
  }
}

/** `path` with `?next=` carrying a safe next (unchanged when there is none) */
export function withNextParam(path: string, next: string | null | undefined): string {
  const safe = safeNextPath(next)
  if (!safe) return path
  return `${path}${path.includes('?') ? '&' : '?'}next=${encodeURIComponent(safe)}`
}
