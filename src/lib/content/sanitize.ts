/**
 * Server-side HTML sanitization for content fields.
 *
 * - Plain text fields: strip ALL HTML tags
 * - Rich text fields: allow only TipTap-safe HTML tags
 *
 * Defense-in-depth: TipTap StarterKit already blocks script/iframe on client,
 * but we sanitize server-side to protect against direct API calls.
 */

/** Strip ALL HTML tags — used for plain text fields (title, subtitle, etc.) */
export function stripHtml(input: string): string {
  // Remove script/style tags AND their content first
  let result = input.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  result = result.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
  // Then strip remaining tags
  return result.replace(/<[^>]*>/g, '')
}

/**
 * Allow only safe HTML tags produced by TipTap StarterKit + Link extension.
 * Strips everything else (script, iframe, style, event handlers, etc.).
 */
const ALLOWED_TAGS = new Set([
  'p', 'br', 'strong', 'em', 'b', 'i',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li',
  'a', 'blockquote', 'code', 'pre',
  'hr',
])

const ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(['href', 'target', 'rel']),
}

/** Named HTML entities that can be abused to smuggle a dangerous URL scheme */
const HREF_NAMED_ENTITIES: Record<string, string> = {
  colon: ':',
  tab: '\t',
  newline: '\n',
  amp: '&',
}

/**
 * Decode HTML entities ONCE, mirroring how a browser decodes an attribute
 * value. Single-pass (no re-scan of replaced output) so double-encoded input
 * like `&amp;#106;` resolves to the literal `&#106;` — exactly as a browser
 * would — rather than being over-decoded into `j`.
 */
function decodeEntitiesOnce(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (match, body: string) => {
    if (body[0] === '#') {
      const code =
        body[1].toLowerCase() === 'x'
          ? Number.parseInt(body.slice(2), 16)
          : Number.parseInt(body.slice(1), 10)
      // Guard against invalid/out-of-range code points (fromCodePoint throws > 0x10FFFF)
      if (Number.isNaN(code) || code > 0x10ffff) return match
      return String.fromCodePoint(code)
    }
    return HREF_NAMED_ENTITIES[body.toLowerCase()] ?? match
  })
}

/**
 * Drop every ASCII control char and space (code point <= 0x20). Browsers ignore
 * these when resolving a URL scheme, so `java\tscript:` and leading whitespace
 * must be removed before the scheme check.
 */
function stripControlAndSpace(input: string): string {
  let result = ''
  for (const char of input) {
    if (char.charCodeAt(0) > 0x20) result += char
  }
  return result
}

/**
 * Allowlist of safe URL schemes for href attributes (default-deny).
 *
 * Hardened against scheme-smuggling bypasses that a naive `startsWith` misses:
 * - HTML-entity-encoded schemes, e.g. `&#106;avascript:` / `&#x6a;avascript:`
 * - control chars / whitespace inside the scheme, e.g. `java\tscript:`
 * - mixed case, e.g. `JaVaScRiPt:`
 * Browsers strip control chars and decode entities before resolving the scheme,
 * so we must do the same before checking.
 */
const SAFE_HREF_SCHEMES = new Set(['http', 'https', 'mailto'])

function isSafeHref(url: string): boolean {
  // Normalize the same way a browser would when determining the scheme:
  // decode entities, then drop ALL control chars / whitespace.
  const normalized = stripControlAndSpace(decodeEntitiesOnce(url)).toLowerCase()

  const schemeMatch = normalized.match(/^([a-z][a-z0-9+.-]*):/)
  if (schemeMatch) {
    // Has an explicit scheme — only allow the safe ones.
    return SAFE_HREF_SCHEMES.has(schemeMatch[1])
  }

  // No scheme → relative URL, path, or anchor (e.g. "/about", "#section"). Safe.
  return true
}

export function sanitizeHtml(input: string): string {
  // Remove script tags and their content entirely
  let result = input.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  // Remove style tags and their content entirely
  result = result.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
  // Remove event handlers (on*)
  result = result.replace(/\s+on\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]*)/gi, '')

  // Filter tags: keep allowed, strip disallowed
  result = result.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, (match, tag: string, attrs: string) => {
    const lowerTag = tag.toLowerCase()
    if (!ALLOWED_TAGS.has(lowerTag)) return ''

    // Filter attributes
    const allowedAttrs = ALLOWED_ATTRS[lowerTag]
    if (!allowedAttrs) {
      // Tag is allowed but no attributes permitted
      return match.startsWith('</') ? `</${lowerTag}>` : `<${lowerTag}>`
    }

    // Parse and filter attributes
    const filteredAttrs: string[] = []
    const attrRegex = /([a-zA-Z-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/g
    let attrMatch
    while ((attrMatch = attrRegex.exec(attrs)) !== null) {
      const attrName = attrMatch[1].toLowerCase()
      const attrValue = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4]
      if (!allowedAttrs.has(attrName)) continue

      // Protocol whitelist for href — block javascript:, data:, vbscript: etc.
      if (attrName === 'href' && !isSafeHref(attrValue)) continue

      // Escape double quotes in attribute values to prevent breakout
      const escapedValue = attrValue.replace(/"/g, '&quot;')
      filteredAttrs.push(`${attrName}="${escapedValue}"`)
    }

    if (match.startsWith('</')) return `</${lowerTag}>`
    return filteredAttrs.length > 0
      ? `<${lowerTag} ${filteredAttrs.join(' ')}>`
      : `<${lowerTag}>`
  })

  return result
}
