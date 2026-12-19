import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireApiAuth, isAuthError } from '@/lib/auth/guard'
import { updateSectionContent } from '@/lib/content/mutations'
import {
  heroContentSchema,
  pillarsInputSchema,
  systemsContentSchema,
  contactContentSchema,
  footerInputSchema,
  footerContentSchema,
  themeContentSchema,
  type HeroContent,
  type PillarsContent,
  type SystemsContent,
  type ContactContent,
  type FooterInput,
  type ThemeContent,
} from '@/lib/validations/content'
import { stripHtml, sanitizeHtml } from '@/lib/content/sanitize'

const VALID_SECTIONS = ['hero', 'pillars', 'systems', 'contact', 'footer', 'theme'] as const
type ValidSection = (typeof VALID_SECTIONS)[number]

/**
 * Strip ALL HTML from every string in a plain-text value (objects and arrays
 * are walked; null, numbers and booleans pass through). Empty strings stay empty.
 */
function stripHtmlDeep<T>(value: T): T {
  if (typeof value === 'string') return stripHtml(value) as T
  if (Array.isArray(value)) return value.map((item) => stripHtmlDeep(item)) as T
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [key, stripHtmlDeep(inner)]),
    ) as T
  }
  return value
}

/** Restrict URL to https:// protocol only (defense-in-depth) */
function sanitizeUrl(url: string | null): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:') return null
    return url
  } catch {
    return null
  }
}

/**
 * Footer link href: an https URL or a same-site path (the rule the preview's
 * safeHref applies). Anything else (javascript:, data:, //host) returns null.
 */
function sanitizeLinkUrl(url: string): string | null {
  if (url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/\\')) return url
  return sanitizeUrl(url)
}

/** Same as sanitizeUrl, for optional URL fields stored as '' when not set */
function sanitizeOptionalUrl(url: string): string {
  return sanitizeUrl(url) ?? ''
}

/** Sanitize hero content: strip HTML from plain text, sanitize rich text */
function sanitizeHeroContent(content: HeroContent) {
  return {
    ...stripHtmlDeep(content),
    description: sanitizeHtml(content.description),
  }
}

/** Sanitize pillars content: strip HTML from plain text fields, https-only pillar URLs */
function sanitizePillarsContent(content: PillarsContent) {
  return {
    ...stripHtmlDeep(content),
    items: content.items.map((item) => ({
      ...stripHtmlDeep(item),
      url: sanitizeUrl(item.url),
    })),
  }
}

/** Sanitize systems section copy: every field is plain text */
function sanitizeSystemsContent(content: SystemsContent) {
  return stripHtmlDeep(content)
}

/** Sanitize contact section copy: plain text everywhere, https-only privacy URL */
function sanitizeContactContent(content: ContactContent) {
  return {
    ...stripHtmlDeep(content),
    privacyUrl: sanitizeOptionalUrl(content.privacyUrl),
  }
}

/** Sanitize footer content and reverse transform camelCase → snake_case for DB */
function sanitizeAndTransformFooterContent(content: FooterInput) {
  const { contactEmail, links, ...rest } = content
  return {
    ...stripHtmlDeep(rest),
    contact_email: contactEmail ? stripHtml(contactEmail) : undefined,
    // A link whose URL is not https or a same-site path is dropped
    links: links.flatMap((link) => {
      const url = sanitizeLinkUrl(link.url)
      return url ? [{ label: stripHtml(link.label), url }] : []
    }),
  }
}

/** Sanitize theme content — defense-in-depth: strip HTML from enum fields, restrict URL schemes */
function sanitizeThemeContent(content: ThemeContent) {
  return {
    colorScheme: stripHtml(content.colorScheme),
    font: stripHtml(content.font),
    logoUrl: sanitizeUrl(content.logoUrl),
    faviconUrl: sanitizeUrl(content.faviconUrl),
  }
}

/**
 * Pair a section's input schema (validation before the DB transform) with its
 * sanitizer, so the sanitizer is typed by what the schema outputs. The
 * sanitized result is checked again against `stored`, the schema the row is
 * read back with, so stripping HTML can never store a row that fails on read
 * (e.g. a headline of only tags becoming '').
 */
function defineSection<S extends z.ZodTypeAny>(
  schema: S,
  sanitize: (validated: z.output<S>) => Record<string, unknown>,
  stored: z.ZodTypeAny,
) {
  return (body: unknown) => {
    const dbContent = sanitize(schema.parse(body))
    stored.parse(dbContent)
    return dbContent
  }
}

const sectionHandlers: Record<ValidSection, (body: unknown) => Record<string, unknown>> = {
  hero: defineSection(heroContentSchema, sanitizeHeroContent, heroContentSchema),
  pillars: defineSection(pillarsInputSchema, sanitizePillarsContent, pillarsInputSchema),
  systems: defineSection(systemsContentSchema, sanitizeSystemsContent, systemsContentSchema),
  contact: defineSection(contactContentSchema, sanitizeContactContent, contactContentSchema),
  // Footer input uses camelCase (contactEmail) from the form; the shared input
  // schema has no transform, and the sanitizer reverse-maps it to snake_case,
  // so the stored check uses the DB-shape footerContentSchema.
  footer: defineSection(footerInputSchema, sanitizeAndTransformFooterContent, footerContentSchema),
  theme: defineSection(themeContentSchema, sanitizeThemeContent, themeContentSchema),
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ section: string }> },
) {
  const auth = await requireApiAuth('admin')
  if (isAuthError(auth)) return auth

  try {
    const { section } = await params

    // Validate section name is in whitelist
    if (!VALID_SECTIONS.includes(section as ValidSection)) {
      return NextResponse.json(
        {
          data: null,
          error: { message: `Invalid section: ${section}`, code: 'NOT_FOUND' },
        },
        { status: 404 },
      )
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        { data: null, error: { message: 'Invalid JSON body', code: 'VALIDATION_ERROR' } },
        { status: 400 },
      )
    }

    // Validate (throws ZodError → 400) and sanitize based on section type
    const dbContent = sectionHandlers[section as ValidSection](body)

    const row = await updateSectionContent(section, dbContent, auth.user.id)

    return NextResponse.json({ data: row, error: null })
  } catch (error) {
    if (error instanceof z.ZodError) {
      const message = error.issues?.[0]?.message ?? 'Validation failed'
      return NextResponse.json(
        {
          data: null,
          error: { message, code: 'VALIDATION_ERROR' },
        },
        { status: 400 },
      )
    }

    console.error('[PATCH /api/content/section]', error instanceof Error ? error.message : error)
    return NextResponse.json(
      {
        data: null,
        error: { message: 'Failed to update content', code: 'UPDATE_ERROR' },
      },
      { status: 500 },
    )
  }
}
