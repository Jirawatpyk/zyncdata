import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireApiAuth, isAuthError } from '@/lib/auth/guard'
import { updateSectionContent } from '@/lib/content/mutations'
import {
  heroInputSchema,
  pillarsInputSchema,
  systemsInputSchema,
  contactInputSchema,
  footerInputSchema,
  footerStoredSchema,
  themeContentSchema,
  heroContentSchema,
  pillarsContentSchema,
  systemsContentSchema,
  contactContentSchema,
  footerContentSchema,
  type HeroContent,
  type PillarsContent,
  type SystemsContent,
  type ContactContent,
  type FooterInput,
  type ThemeContent,
} from '@/lib/validations/content'
import { stripHtml } from '@/lib/content/sanitize'
import { toPlainText } from '@/lib/content/plain-text'
import { safeHttpsUrl, safeLinkHref } from '@/lib/content/safe-link'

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
  return safeHttpsUrl(url)
}

/** Same as sanitizeUrl, for optional URL fields stored as '' when not set */
function sanitizeOptionalUrl(url: string): string {
  return sanitizeUrl(url) ?? ''
}

/**
 * Sanitize hero content: every field is plain text. `description` was rich text before the
 * landing redesign (it renders as plain text after the bold subtitle), so any markup a client
 * still sends is reduced to its text, block breaks kept as spaces.
 */
function sanitizeHeroContent(content: HeroContent) {
  return {
    ...stripHtmlDeep(content),
    description: toPlainText(content.description),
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
    // A link whose URL is not https or a safe same-site path is dropped (the input schema
    // already rejects it inline; this is defence in depth for direct API calls). A kept URL is
    // stored as typed (trimmed), so the editor shows '/นโยบาย' back rather than its encoding;
    // every renderer runs it through safeLinkHref again, which encodes it.
    links: links.flatMap((link) => {
      const url = link.url.trim()
      return safeLinkHref(url) ? [{ label: stripHtml(link.label), url }] : []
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
 * sanitized result is checked again against `stored` (the input rules on the
 * stored shape), so stripping HTML can never store a value the editor would
 * reject (e.g. a headline of only tags becoming ''), and against `read`, the
 * schema the landing reads the row with, so a stored row always renders.
 */
function defineSection<S extends z.ZodTypeAny>(
  schema: S,
  sanitize: (validated: z.output<S>) => Record<string, unknown>,
  stored: z.ZodTypeAny,
  read: z.ZodTypeAny,
) {
  return (body: unknown) => {
    const dbContent = sanitize(schema.parse(body))
    stored.parse(dbContent)
    read.parse(dbContent)
    return dbContent
  }
}

const sectionHandlers: Record<ValidSection, (body: unknown) => Record<string, unknown>> = {
  hero: defineSection(heroInputSchema, sanitizeHeroContent, heroInputSchema, heroContentSchema),
  pillars: defineSection(pillarsInputSchema, sanitizePillarsContent, pillarsInputSchema, pillarsContentSchema),
  systems: defineSection(systemsInputSchema, sanitizeSystemsContent, systemsInputSchema, systemsContentSchema),
  contact: defineSection(contactInputSchema, sanitizeContactContent, contactInputSchema, contactContentSchema),
  // Footer input uses camelCase (contactEmail) from the form; the shared input
  // schema has no transform, and the sanitizer reverse-maps it to snake_case,
  // so the stored checks use the DB shape (footerStoredSchema, footerContentSchema).
  footer: defineSection(footerInputSchema, sanitizeAndTransformFooterContent, footerStoredSchema, footerContentSchema),
  theme: defineSection(themeContentSchema, sanitizeThemeContent, themeContentSchema, themeContentSchema),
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
