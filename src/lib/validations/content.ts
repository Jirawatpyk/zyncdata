import { z } from 'zod'

import { SYSTEM_CATEGORIES } from '@/lib/validations/system'
import { safeHttpsUrl, safeLinkHref } from '@/lib/content/safe-link'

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
    // Retired from the page (the legend now leads with the online count); kept so stored rows parse
    total: '{total} {systems}:',
    lastCheck: 'last check {t} ago',
    // Replaces lastCheck once the newest check is older than 12 hours (the status may be out of date)
    stale: 'Last known status, checked {t} ago',
    liveNone: 'Systems are being added to the portal.',
  },
  // The hero's system hub, read by screen readers (the toolbar's name, a node's description)
  arc: {
    label: 'DxT systems. Arrow keys move between systems.',
    focusText: '{desc}. Press Enter to show it in the Systems list.',
  },
  // The hub's overflow node when more systems exist than fit: visible text and accessible name
  hub: {
    more: '+{n}',
    moreAria: '{n} more systems. Show the Systems list.',
  },
  // The hero's two actions. signIn: signed out, to the sign-in page; mySystems: signed in, to the
  // Systems list (it replaces signIn); talk: both states, to the contact form's heading
  actions: {
    signIn: 'Sign in',
    talk: 'Talk to DxT',
    mySystems: 'Your systems',
  },
  // Retired from the page (the signed-in panel left the hero); kept so stored rows parse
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
  // The featured card's visible action when signed in (it opens the system in a new tab)
  openCta: 'Open',
  empty: 'Systems are being added to the portal.',
  emptyLink: 'Talk to DxT',
  openAria: '{name}, {status}. Open: {desc} (opens in a new tab)',
  signInAria: '{name}, {status}. Sign in to open: {desc}',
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

// ── Read vs input ──────────────────────────────────────────────────
// Each section has two schemas built from one shape:
// - READ (`*ContentSchema`): rows from the DB. Lenient, so the public page never throws: a missing
//   key or a blank required string ('' or spaces) reads as its default, so the landing never shows
//   an empty label, button or error message.
// - INPUT (`*InputSchema`): editor forms and PATCH bodies. Required copy may not be blank, and URLs
//   follow the rules the server sanitizers apply, so the admin sees the problem inline instead of
//   the server silently dropping it.
// Only the facts DxT has not supplied yet and optional overrides may be '' (OPTIONAL lists below).

type Mode = 'read' | 'input'

export const REQUIRED_COPY_MESSAGE = 'This text is required'

const isFilled = (value: string) => value.trim().length > 0

/** A copy string that falls back to `fallback` when the key is missing; on input, blank is an error */
function copyText(fallback: string, mode: Mode, optional = false) {
  return (mode === 'input' && !optional ? z.string().refine(isFilled, REQUIRED_COPY_MESSAGE) : z.string()).default(fallback)
}

/** An object of copy fields, each defaulted; a missing group parses to all defaults */
function textGroup<T extends Record<string, string>>(defaults: T, mode: Mode, optional: readonly (keyof T)[] = []) {
  const shape = Object.fromEntries(
    Object.entries(defaults).map(([key, value]) => [key, copyText(value, mode, optional.includes(key))]),
  ) as { [K in keyof T]: z.ZodDefault<z.ZodString> }
  return z.object(shape).prefault({} as z.input<z.ZodObject<{ [K in keyof T]: z.ZodDefault<z.ZodString> }>>)
}

/**
 * Drop every blank string property (deep, through objects and arrays of objects) so the read
 * schema's default applies. Facts default to '' anyway; required copy gets its default back.
 * `keep` names fields with no default (title, copyright, ...): they are left as stored, so the
 * read rule for them stays exactly what it was.
 */
export function dropBlankStrings(value: unknown, keep: ReadonlySet<string> = new Set()): unknown {
  if (Array.isArray(value)) return value.map((item) => dropBlankStrings(item, keep))
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key, inner]) => keep.has(key) || !(typeof inner === 'string' && !isFilled(inner)))
      .map(([key, inner]) => [key, dropBlankStrings(inner, keep)]),
  )
}

/** The read-side preprocess, keeping the named no-default fields */
const dropBlank = (...keep: string[]) => {
  const keys = new Set(keep)
  return (value: unknown) => dropBlankStrings(value, keys)
}

/** A required field with no default: non-empty on read (as stored), not blank on input */
function requiredField(message: string, mode: Mode) {
  return mode === 'input' ? z.string().min(1, message).refine(isFilled, message) : z.string().min(1, message)
}

/** '' or an https:// URL (privacy policy link; empty hides the link) */
export const optionalHttpsUrlSchema = z
  .string()
  .refine((value) => value === '' || safeHttpsUrl(value) !== null, 'Enter a full https:// URL, or leave it empty')

/** Optional email that also accepts '' (empty = not set) */
const optionalEmailSchema = z.string().email('Invalid email').optional().or(z.literal(''))

/** The pillar icons the landing draws (anything else draws as the building) */
export const PILLAR_ICONS = ['building', 'lightbulb', 'brain', 'gamepad'] as const
export type PillarIcon = (typeof PILLAR_ICONS)[number]

// ── Hero ───────────────────────────────────────────────────────────

function heroShape(mode: Mode) {
  return z.object({
    // Site name: the document title and og:siteName (not shown on the page)
    title: requiredField('Title is required', mode),
    subtitle: requiredField('Subtitle is required', mode),
    // Plain text (rich text before the redesign: readers reduce old HTML with toPlainText)
    description: requiredField('Description is required', mode),
    // The landing H1
    statement: requiredField('Headline is required', mode).default(HERO_COPY_DEFAULTS.statement),
    legend: textGroup(HERO_COPY_DEFAULTS.legend, mode),
    arc: textGroup(HERO_COPY_DEFAULTS.arc, mode),
    hub: textGroup(HERO_COPY_DEFAULTS.hub, mode),
    actions: textGroup(HERO_COPY_DEFAULTS.actions, mode),
    mine: textGroup(HERO_COPY_DEFAULTS.mine, mode),
  })
}

export const heroInputSchema = heroShape('input')
export const heroContentSchema = z.preprocess(dropBlank('title', 'subtitle', 'description'), heroShape('read'))

// ── Pillars (business lines) ───────────────────────────────────────

function pillarItemShape(mode: Mode) {
  return z.object({
    title: requiredField('Title is required', mode),
    description: requiredField('Description is required', mode),
    // The landing links only https pillar URLs (the PATCH route nulls anything else)
    url: mode === 'input'
      ? z.string().refine((value) => safeHttpsUrl(value) !== null, 'Enter a full https:// URL, or leave it empty').nullable()
      : z.string().url().nullable(),
    icon: z.string().optional(),
    // Systems in this category are listed under this pillar (null = none)
    category: z.enum(SYSTEM_CATEGORIES).nullable().default(null),
    // Overrides the default "Visit {domain}" link text when not empty
    linkLabel: copyText('', mode, true),
  })
}

export const pillarItemSchema = pillarItemShape('read')

function pillarsCopyShape(mode: Mode) {
  return {
    visit: copyText(PILLARS_COPY_DEFAULTS.visit, mode),
    pipelineLabel: copyText(PILLARS_COPY_DEFAULTS.pipelineLabel, mode),
    emptyText: copyText(PILLARS_COPY_DEFAULTS.emptyText, mode),
    emptyLink: copyText(PILLARS_COPY_DEFAULTS.emptyLink, mode),
    otherHeading: copyText(PILLARS_COPY_DEFAULTS.otherHeading, mode),
  }
}

export const DUPLICATE_PILLAR_CATEGORY_MESSAGE = 'Each category can be linked to only one pillar'

function pillarsObjectShape(mode: Mode) {
  return z.object({
    // Kept for old rows and the admin overview; the redesigned landing does not show it
    heading: z.string().default(''),
    items: z.array(pillarItemShape(mode)).min(1),
    ...pillarsCopyShape(mode),
  })
}

/**
 * Pillars as stored in the DB. A category linked to more than one pillar
 * (manual edit, migration) never throws on read: the first pillar keeps it
 * and later ones are read as unlinked, so the public page still renders.
 */
export const pillarsContentSchema = z.preprocess(
  dropBlank('title', 'description'),
  pillarsObjectShape('read').transform((data) => {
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
  }),
)

/**
 * Pillars on the write path (editor form, PATCH body): each category may be
 * linked to only one pillar, and pillar URLs must be https.
 */
export const pillarsInputSchema = pillarsObjectShape('input').superRefine((data, ctx) => {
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

function systemsShape(mode: Mode) {
  return z.object({
    ...textGroup(systemsTextDefaults, mode).unwrap().shape,
    status: z
      .object({
        ...textGroup(statusTextDefaults, mode).unwrap().shape,
        count: textGroup(statusCountDefaults, mode),
      })
      .prefault({}),
  })
}

export const systemsInputSchema = systemsShape('input')
export const systemsContentSchema = z.preprocess(dropBlank(), systemsShape('read'))

// ── Contact section (new) ──────────────────────────────────────────

const { form: contactFormDefaults, ...contactTextDefaults } = CONTACT_CONTENT_DEFAULTS
const { errors: contactErrorDefaults, ...contactFormTextDefaults } = contactFormDefaults
const contactTopDefaults = {
  heading: contactTextDefaults.heading,
  lead: contactTextDefaults.lead,
  emailLead: contactTextDefaults.emailLead,
  replyTime: contactTextDefaults.replyTime,
}

function contactShape(mode: Mode) {
  return z.object({
    // heading, lead, emailLead; replyTime is a fact: empty until DxT supplies it
    ...textGroup(contactTopDefaults, mode, ['replyTime']).unwrap().shape,
    privacyUrl: optionalHttpsUrlSchema.default(CONTACT_CONTENT_DEFAULTS.privacyUrl),
    form: z
      .object({
        ...textGroup(contactFormTextDefaults, mode, [
          'privacyLinkText',
          'namePlaceholder',
          'emailPlaceholder',
          'messagePlaceholder',
        ]).unwrap().shape,
        errors: textGroup(contactErrorDefaults, mode),
      })
      .prefault({}),
  })
}

export const contactInputSchema = contactShape('input')
export const contactContentSchema = z.preprocess(dropBlank(), contactShape('read'))

// ── Footer ─────────────────────────────────────────────────────────

const { nav: footerNavDefaults, ...footerTextDefaults } = FOOTER_COPY_DEFAULTS

/** States the safeLinkHref rule (the editors show it inline; the API returns it) */
export const FOOTER_LINK_URL_MESSAGE =
  'Enter a full https:// URL, or a path on this site that starts with a single / (for example /privacy). Not //, and no backslashes or control characters.'

/** Footer fields shared by the DB schema and the camelCase input schema */
function footerSharedShape(mode: Mode) {
  return {
    copyright: requiredField('Copyright is required', mode),
    links: z.array(z.object({
      label: requiredField('Label is required', mode),
      url: mode === 'input'
        ? z.string().min(1, 'URL is required').refine((value) => safeLinkHref(value) !== null, FOOTER_LINK_URL_MESSAGE)
        : z.string().min(1, 'URL is required'),
    })),
    ...textGroup(footerTextDefaults, mode, ['privacyLinkText']).unwrap().shape,
    nav: textGroup(footerNavDefaults, mode),
  }
}

function footerDbShape(mode: Mode) {
  return z
    .object({
      ...footerSharedShape(mode),
      contact_email: optionalEmailSchema,
    })
    .transform(({ contact_email, ...rest }) => ({
      ...rest,
      contactEmail: contact_email || undefined,
    }))
}

/**
 * Footer as stored in the DB (snake_case `contact_email`), transformed to the
 * app shape (camelCase `contactEmail`). Use for rows read from the DB.
 */
export const footerContentSchema = z.preprocess(dropBlank('copyright', 'label', 'url'), footerDbShape('read'))

/** The DB shape with the input rules: the PATCH route's check of the sanitized row it stores */
export const footerStoredSchema = footerDbShape('input')

/**
 * Footer in the app shape (camelCase `contactEmail`, no transform). Use for
 * editor forms and PATCH bodies, which carry already transformed content.
 */
export const footerInputSchema = z.object({
  ...footerSharedShape('input'),
  contactEmail: optionalEmailSchema,
})

/** The app shape, read leniently (the admin preview's payload, from the content cache) */
export const footerAppSchema = z.preprocess(
  dropBlank('copyright', 'label', 'url'),
  z.object({
    ...footerSharedShape('read'),
    contactEmail: optionalEmailSchema,
  }),
)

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
  heading: '',
  items: [],
  ...z.object(pillarsCopyShape('read')).parse({}),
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
