import 'server-only'

/**
 * Pillar link hiding for signed-out visitors. A pillar (business line) may link to the very
 * address of one of its systems (e.g. the SLS sign-in page); showing it would hand out a system
 * URL that the cards hide. Server-only: the raw system URLs never leave the server.
 */

/**
 * A URL in comparable form: lower-case scheme and host, default port dropped, trailing slashes
 * of the path stripped, query kept, fragment ignored. Null when it does not parse.
 */
export function normaliseUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  let u: URL
  try {
    u = new URL(raw.trim())
  } catch {
    return null
  }
  // URL already lower-cases the scheme and host and drops the scheme's default port
  const path = u.pathname.replace(/\/+$/, '')
  return `${u.protocol}//${u.host}${path}${u.search}`
}

/** The normalised URLs of a set of systems, for {@link hideSystemPillarLinks} */
export function systemUrlKeys(urls: Iterable<string | null | undefined>): Set<string> {
  const keys = new Set<string>()
  for (const url of urls) {
    const key = normaliseUrl(url)
    if (key) keys.add(key)
  }
  return keys
}

interface PillarLinkFields {
  url: string | null
  linkLabel: string
}

/**
 * The pillars with every link that points at a system (same normalised URL as an enabled
 * system) removed: `url` null and `linkLabel` empty. Pillars that do not match are returned as is.
 * `keys` null means the system URLs are unknown (the read failed): every link is removed.
 */
export function hideSystemPillarLinks<T extends PillarLinkFields>(
  items: readonly T[],
  keys: ReadonlySet<string> | null,
): T[] {
  return items.map((item) => {
    if (keys === null) return item.url || item.linkLabel ? { ...item, url: null, linkLabel: '' } : item
    const key = normaliseUrl(item.url)
    return key && keys.has(key) ? { ...item, url: null, linkLabel: '' } : item
  })
}
