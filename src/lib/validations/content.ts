import { z } from 'zod'

import { SYSTEM_CATEGORIES } from '@/lib/validations/system'

// ── Landing redesign copy defaults ─────────────────────────────────
// Approved design copy (LandingC "Arc gateway"). Every key is optional in the
// stored JSON: an old row without it parses to these values, so the page can
// never throw on a missing key. Groups mirror the design's `cms` object.
// Facts DxT has not supplied yet (reply time, privacy URL, contact email) are
// empty strings; the UI hides any line built on an empty fact.
// Template tokens such as {name} or {replyTime} are filled in by the UI.

export const HERO_COPY_DEFAULTS = {
  statement: 'One portal to access and monitor all DxT systems.',
  legend: {
    total: '{total} {systems}:',
    lastCheck: 'last check {t} ago',
    liveNone: 'Systems are being added to the portal.',
  },
  arc: {
    label: 'DxT systems. Arrow keys move between systems.',
    focusText: '{desc}. Press Enter to show it in the Systems list.',
  },
  mine: {
    heading: 'Your systems',
    all: 'See all systems',
    empty: 'No systems are linked to your account yet.',
    contactLead: 'Need another system, or something new?',
    contactLink: 'Contact DxT',
  },
}

export const PILLARS_COPY_DEFAULTS = {
  visit: 'Visit {domain}',
  pipelineLabel: 'In the pipeline',
  emptyText: 'No systems in the portal yet',
  emptyLink: 'Talk to DxT',
  otherHeading: 'Other',
}

export const SYSTEMS_COPY_DEFAULTS = {
  heading: 'Systems',
  subtitle: 'Every DxT system in the portal, grouped by business line, with its current status.',
  signedOutNote: 'Sign in to open the systems that are online.',
  signInCta: 'Sign in to open',
  empty: 'Systems are being added to the portal.',
  emptyLink: 'Talk to DxT',
  openAria: '{name}, {status}. Open: {desc} (opens in a new tab)',
  signInAria: '{name}, {status}. Sign in to open: {desc}',
  soonAria: '{name}, {status}. See details',
  newTab: '(opens in a new tab)',
  status: {
    online: 'Online',
    soon: 'Coming soon',
    offline: 'Offline',
    unknown: 'Status unknown',
    checked: 'Online · checked {t} ago',
    offChecked: 'Offline · checked {t} ago',
    one: 'system',
    many: 'systems',
    catMetaTotal: '{n} {systems}',
    catMetaNone: '{n} {systems}, all coming soon',
    count: {
      online: '{n} online',
      offline: '{n} offline',
      unknown: '{n} status unknown',
      soon: '{n} coming soon',
    },
  },
}

export const CONTACT_CONTENT_DEFAULTS = {
  heading: 'Contact DxT',
  lead: 'Questions about a system, access for your team, or a new project? Send the DxT team a message.',
  emailLead: 'Prefer email? Write to',
  replyTime: '',
  privacyUrl: '',
  form: {
    heading: 'Talk to DxT',
    nameLabel: 'Name',
    emailLabel: 'Work email',
    messageLabel: 'What do you need?',
    namePlaceholder: '',
    emailPlaceholder: '',
    messagePlaceholder: '',
    submit: 'Send to DxT',
    sending: 'Sending…',
    retry: 'Try again',
    requiredNote: '* Required',
    replyNote: 'We reply within {replyTime}.',
    privacyLead: 'How we use your details:',
    privacyLinkText: '',
    sentTitle: 'Thanks, {name}.',
    sentTitleNoName: 'Thanks.',
    sentBody: "Your message is with the DxT team. We'll reply to {email} within {replyTime}.",
    sentBodyNoEmail: "Your message is with the DxT team. We'll reply to the email you gave within {replyTime}.",
    sendAnother: 'Send another message',
    error: "We couldn't send your message. Try again, or email us at {contact}.",
    rateLimited: "You've sent several messages in a short time. Wait a few minutes and try again, or email us at {contact}.",
    errorNoEmail: "We couldn't send your message. Try again in a few minutes.",
    rateLimitedNoEmail: "You've sent several messages in a short time. Wait a few minutes and try again.",
    errors: {
      name: 'Enter your name.',
      emailEmpty: 'Enter your work email.',
      emailFormat: 'Enter an email like name@company.com.',
      message: 'Tell us what you need, in a sentence or two.',
    },
  },
}

export const FOOTER_COPY_DEFAULTS = {
  descriptor: 'Smart Platform & Solutions',
  privacyLinkText: '',
  signInHelp: 'Trouble signing in? Email',
  signInHelpNoEmail: 'Trouble signing in?',
  signInHelpLink: 'Send us a message',
  nav: {
    systems: 'Systems',
    contact: 'Contact',
    signIn: 'Sign in',
    mySystems: 'Your systems',
  },
}

/** A string that falls back to `fallback` when the key is missing */
const text = (fallback: string) => z.string().default(fallback)

/** An object of text fields, each defaulted; a missing group parses to all defaults */
function textGroup<T extends Record<string, string>>(defaults: T) {
  const shape = Object.fromEntries(
    Object.entries(defaults).map(([key, value]) => [key, text(value)]),
  ) as { [K in keyof T]: z.ZodDefault<z.ZodString> }
  return z.object(shape).prefault({} as z.input<z.ZodObject<{ [K in keyof T]: z.ZodDefault<z.ZodString> }>>)
}

/** '' or an https:// URL (privacy policy link; empty hides the link) */
export const optionalHttpsUrlSchema = z
  .string()
  .refine((value) => {
    if (value === '') return true
    try {
      return new URL(value).protocol === 'https:'
    } catch {
      return false
    }
  }, 'Enter a full https:// URL, or leave it empty')

/** Optional email that also accepts '' (empty = not set) */
const optionalEmailSchema = z.string().email('Invalid email').optional().or(z.literal(''))

// ── Hero ───────────────────────────────────────────────────────────

export const heroContentSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  subtitle: z.string().min(1, 'Subtitle is required'),
  description: z.string().min(1, 'Description is required'),
  // The landing H1. `title` stays for metadata and the admin overview.
  statement: z.string().min(1, 'Headline is required').default(HERO_COPY_DEFAULTS.statement),
  legend: textGroup(HERO_COPY_DEFAULTS.legend),
  arc: textGroup(HERO_COPY_DEFAULTS.arc),
  mine: textGroup(HERO_COPY_DEFAULTS.mine),
})

// ── Pillars (business lines) ───────────────────────────────────────

export const pillarItemSchema = z.object({
  title: z.string().min(1, 'Title is required'),
  description: z.string().min(1, 'Description is required'),
  url: z.string().url().nullable(),
  icon: z.string().optional(),
  // Systems in this category are listed under this pillar (null = none)
  category: z.enum(SYSTEM_CATEGORIES).nullable().default(null),
  // Overrides the default "Visit {domain}" link text when not empty
  linkLabel: text(''),
})

const pillarsCopyShape = {
  visit: text(PILLARS_COPY_DEFAULTS.visit),
  pipelineLabel: text(PILLARS_COPY_DEFAULTS.pipelineLabel),
  emptyText: text(PILLARS_COPY_DEFAULTS.emptyText),
  emptyLink: text(PILLARS_COPY_DEFAULTS.emptyLink),
  otherHeading: text(PILLARS_COPY_DEFAULTS.otherHeading),
}

export const DUPLICATE_PILLAR_CATEGORY_MESSAGE = 'Each category can be linked to only one pillar'

const pillarsObjectSchema = z.object({
  heading: z.string().min(1, 'Heading is required'),
  items: z.array(pillarItemSchema).min(1),
  ...pillarsCopyShape,
})

/**
 * Pillars as stored in the DB. A category linked to more than one pillar
 * (manual edit, migration) never throws on read: the first pillar keeps it
 * and later ones are read as unlinked, so the public page still renders.
 */
export const pillarsContentSchema = pillarsObjectSchema.transform((data) => {
  const seen = new Set<string>()
  return {
    ...data,
    items: data.items.map((item) => {
      if (item.category === null) return item
      if (seen.has(item.category)) return { ...item, category: null }
      seen.add(item.category)
      return item
    }),
  }
})

/**
 * Pillars on the write path (editor form, PATCH body, preview payload):
 * each category may be linked to only one pillar.
 */
export const pillarsInputSchema = pillarsObjectSchema.superRefine((data, ctx) => {
  const seen = new Set<string>()
  data.items.forEach((item, index) => {
    if (item.category === null) return
    if (seen.has(item.category)) {
      ctx.addIssue({
        code: 'custom',
        message: DUPLICATE_PILLAR_CATEGORY_MESSAGE,
        path: ['items', index, 'category'],
      })
    }
    seen.add(item.category)
  })
})

// ── Systems section ────────────────────────────────────────────────

const { status: systemsStatusDefaults, ...systemsTextDefaults } = SYSTEMS_COPY_DEFAULTS
const { count: statusCountDefaults, ...statusTextDefaults } = systemsStatusDefaults

export const systemsContentSchema = z.object({
  heading: z.string(),
  subtitle: z.string(),
  signedOutNote: text(systemsTextDefaults.signedOutNote),
  signInCta: text(systemsTextDefaults.signInCta),
  empty: text(systemsTextDefaults.empty),
  emptyLink: text(systemsTextDefaults.emptyLink),
  openAria: text(systemsTextDefaults.openAria),
  signInAria: text(systemsTextDefaults.signInAria),
  soonAria: text(systemsTextDefaults.soonAria),
  newTab: text(systemsTextDefaults.newTab),
  status: z
    .object({
      ...textGroup(statusTextDefaults).unwrap().shape,
      count: textGroup(statusCountDefaults),
    })
    .prefault({}),
})

// ── Contact section (new) ──────────────────────────────────────────

const { form: contactFormDefaults } = CONTACT_CONTENT_DEFAULTS
const { errors: contactErrorDefaults, ...contactFormTextDefaults } = contactFormDefaults

export const contactContentSchema = z.object({
  heading: text(CONTACT_CONTENT_DEFAULTS.heading),
  lead: text(CONTACT_CONTENT_DEFAULTS.lead),
  emailLead: text(CONTACT_CONTENT_DEFAULTS.emailLead),
  // Fact placeholders: empty until DxT supplies them
  replyTime: text(CONTACT_CONTENT_DEFAULTS.replyTime),
  privacyUrl: optionalHttpsUrlSchema.default(CONTACT_CONTENT_DEFAULTS.privacyUrl),
  form: z
    .object({
      ...textGroup(contactFormTextDefaults).unwrap().shape,
      errors: textGroup(contactErrorDefaults),
    })
    .prefault({}),
})

// ── Footer ─────────────────────────────────────────────────────────

const { nav: footerNavDefaults, ...footerTextDefaults } = FOOTER_COPY_DEFAULTS

/** Footer fields shared by the DB schema and the camelCase input schema */
const footerSharedShape = {
  copyright: z.string().min(1, 'Copyright is required'),
  links: z.array(z.object({ label: z.string().min(1, 'Label is required'), url: z.string().min(1, 'URL is required') })),
  ...textGroup(footerTextDefaults).unwrap().shape,
  nav: textGroup(footerNavDefaults),
}

/**
 * Footer as stored in the DB (snake_case `contact_email`), transformed to the
 * app shape (camelCase `contactEmail`). Use for rows read from the DB.
 */
export const footerContentSchema = z
  .object({
    ...footerSharedShape,
    contact_email: optionalEmailSchema,
  })
  .transform(({ contact_email, ...rest }) => ({
    ...rest,
    contactEmail: contact_email || undefined,
  }))

/**
 * Footer in the app shape (camelCase `contactEmail`, no transform). Use for
 * editor forms, PATCH bodies and preview payloads, which carry already
 * transformed content.
 */
export const footerInputSchema = z.object({
  ...footerSharedShape,
  contactEmail: optionalEmailSchema,
})

// Theme & Branding (Story 4-2)
export const COLOR_SCHEMES = ['dxt-default', 'ocean-blue', 'midnight-purple'] as const
export type ColorScheme = (typeof COLOR_SCHEMES)[number]

export const FONT_OPTIONS = ['nunito', 'inter', 'open-sans'] as const
export type FontOption = (typeof FONT_OPTIONS)[number]

export const themeContentSchema = z.object({
  colorScheme: z.enum(COLOR_SCHEMES),
  font: z.enum(FONT_OPTIONS),
  logoUrl: z.string().url().nullable(),
  faviconUrl: z.string().url().nullable(),
})

export const COLOR_SCHEME_PALETTES: Record<ColorScheme, { primary: string; secondary: string; accent: string }> = {
  'dxt-default': { primary: '#41b9d5', secondary: '#5371ff', accent: '#6ce6e9' },
  'ocean-blue': { primary: '#0077b6', secondary: '#00b4d8', accent: '#90e0ef' },
  'midnight-purple': { primary: '#7c3aed', secondary: '#a78bfa', accent: '#c4b5fd' },
}

export const FONT_FAMILY_MAP: Record<FontOption, string> = {
  'nunito': "'Nunito', sans-serif",
  'inter': "'Inter', sans-serif",
  'open-sans': "'Open Sans', sans-serif",
}

/** Google Fonts CSS URLs for iframe/preview contexts where next/font is unavailable */
export const GOOGLE_FONTS_URL: Record<FontOption, string> = {
  'nunito': 'https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700&display=swap',
  'inter': 'https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&display=swap',
  'open-sans': 'https://fonts.googleapis.com/css2?family=Open+Sans:wght@400;600;700&display=swap',
}

// ── Fallbacks for rows that do not exist yet (deploy safety) ──────

// Bypasses pillarsContentSchema (which requires at least one item) because it
// covers a missing pillars row; the landing renders no pillar rows for it.
export const PILLARS_FALLBACK: PillarsContent = {
  heading: 'Our Pillars',
  items: [],
  ...z.object(pillarsCopyShape).parse({}),
}

export const CONTACT_FALLBACK: ContactContent = contactContentSchema.parse({})

export const THEME_FALLBACK: ThemeContent = { colorScheme: 'dxt-default', font: 'nunito', logoUrl: null, faviconUrl: null }

export type HeroContent = z.infer<typeof heroContentSchema>
export type PillarItem = z.infer<typeof pillarItemSchema>
export type PillarsContent = z.infer<typeof pillarsContentSchema>
export type SystemsContent = z.infer<typeof systemsContentSchema>
export type FooterContent = z.infer<typeof footerContentSchema>
export type FooterInput = z.infer<typeof footerInputSchema>
export type ContactContent = z.infer<typeof contactContentSchema>
export type ThemeContent = z.infer<typeof themeContentSchema>
