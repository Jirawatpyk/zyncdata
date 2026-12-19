import { NextResponse } from 'next/server'
import { requireApiAuth, isAuthError } from '@/lib/auth/guard'
import { getEnabledSystemsByCategory } from '@/lib/systems/queries'
import { getThemeCssVars, getThemeFontVar } from '@/lib/content/theme-provider'
import {
  heroContentSchema,
  pillarsInputSchema,
  systemsContentSchema,
  contactContentSchema,
  themeContentSchema,
  footerInputSchema,
  FONT_FAMILY_MAP,
  GOOGLE_FONTS_URL,
} from '@/lib/validations/content'
import { SYSTEM_CATEGORIES } from '@/lib/validations/system'
import { ErrorCode } from '@/lib/errors/codes'
import { z } from 'zod'

// Footer uses the shared camelCase input schema because data arrives from the
// React Query cache (already transformed by footerContentSchema). Contact
// prefaults so a client cached before the contact section existed still previews.
const previewPayloadSchema = z.object({
  hero: heroContentSchema,
  pillars: pillarsInputSchema,
  footer: footerInputSchema,
  systems: systemsContentSchema,
  contact: contactContentSchema.prefault({}),
  theme: themeContentSchema,
})

type PreviewPayload = z.infer<typeof previewPayloadSchema>

interface PreviewSystem {
  name: string
  description: string | null
  status: string | null
}

type StatusKey = 'online' | 'offline' | 'unknown' | 'soon'

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

/** Replace {token} placeholders; unknown tokens stay as typed. Escape the result before output. */
function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  )
}

/**
 * Href for the preview iframe (which allows scripts): https URLs and same-site
 * paths only, so a stored `javascript:` link can never run. Null = plain text.
 */
function safeHref(url: string | null | undefined): string | null {
  if (!url) return null
  if (url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/\\')) return url
  try {
    return new URL(url).protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

function linkOrText(url: string | null | undefined, label: string, style: string): string {
  const href = safeHref(url)
  return href
    ? `<a href="${escapeHtml(href)}" style="${style}">${escapeHtml(label)}</a>`
    : `<span style="${style}">${escapeHtml(label)}</span>`
}

function statusKey(status: string | null): StatusKey {
  if (status === 'online' || status === 'offline') return status
  if (status === 'coming_soon') return 'soon'
  return 'unknown'
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}

/** Each non-zero status count ("2 online", "3 coming soon"), in a fixed order */
function countParts(payload: PreviewPayload, systems: PreviewSystem[]): string[] {
  const counts: Record<StatusKey, number> = { online: 0, offline: 0, unknown: 0, soon: 0 }
  systems.forEach((sys) => { counts[statusKey(sys.status)] += 1 })
  return (['online', 'offline', 'unknown', 'soon'] as const)
    .filter((key) => counts[key] > 0)
    .map((key) => fill(payload.systems.status.count[key], { n: counts[key] }))
}

/** A business line's meta line: "{n} {systems}" plus each non-zero count, as on the landing page */
function countSummary(payload: PreviewPayload, systems: PreviewSystem[]): string {
  const words = payload.systems.status
  const n = systems.length
  const noun = n === 1 ? words.one : words.many
  if (systems.every((sys) => statusKey(sys.status) === 'soon')) {
    return fill(words.catMetaNone, { n, systems: noun })
  }
  return [fill(words.catMetaTotal, { n, systems: noun }), ...countParts(payload, systems)].join(', ')
}

function buildSystemRow(
  payload: PreviewPayload,
  row: { title: string; description?: string; url?: string | null; linkLabel?: string },
  rowSystems: PreviewSystem[],
): string {
  const { systems: copy, pillars } = payload
  const live = rowSystems.filter((sys) => statusKey(sys.status) !== 'soon')
  const soon = rowSystems.filter((sys) => statusKey(sys.status) === 'soon')
  const pillarLink = row.url
    ? `<p style="margin-top:0.5rem">${linkOrText(row.url, row.linkLabel || fill(pillars.visit, { domain: domainOf(row.url) }), 'font-size:0.875rem;font-weight:600;color:#1f2937')}</p>`
    : ''

  const body = rowSystems.length === 0
    ? `<p style="font-size:0.875rem;color:#6b7280">${escapeHtml(pillars.emptyText)} <a href="#contact" style="font-weight:600;color:#1f2937">${escapeHtml(pillars.emptyLink)}</a></p>`
    : `<p style="font-size:0.875rem;color:#6b7280;margin-bottom:1rem">${escapeHtml(countSummary(payload, rowSystems))}</p>
      ${live.length > 0 ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:1rem">
        ${live.map((sys) => `
          <div style="border:1px solid #e5e7eb;border-radius:0.75rem;padding:1.25rem">
            <h4 style="font-weight:600;color:#1f2937">${escapeHtml(sys.name)}</h4>
            <p style="font-size:0.75rem;font-weight:600;color:#374151;margin-top:0.25rem">${escapeHtml(copy.status[statusKey(sys.status)])}</p>
            ${sys.description ? `<p style="font-size:0.875rem;color:#6b7280;margin-top:0.5rem">${escapeHtml(sys.description)}</p>` : ''}
            <p style="font-size:0.875rem;font-weight:600;color:#1f2937;margin-top:0.75rem">${escapeHtml(copy.signInCta)}</p>
          </div>
        `).join('')}
      </div>` : ''}
      ${soon.length > 0 ? `<div style="margin-top:1rem">
        <p style="font-size:0.75rem;font-weight:600;color:#374151;text-transform:uppercase;letter-spacing:0.05em">${escapeHtml(pillars.pipelineLabel)}</p>
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.5rem">
          ${soon.map((sys) => `<span style="border:1px solid #e5e7eb;border-radius:9999px;padding:0.25rem 0.75rem;font-size:0.875rem">${escapeHtml(sys.name)}</span>`).join('')}
        </div>
      </div>` : ''}`

  return `
    <div style="border-top:1px solid #e5e7eb;padding:2rem 0">
      <h3 style="font-size:1.25rem;font-weight:700;color:#1f2937">${escapeHtml(row.title)}</h3>
      ${row.description ? `<p style="margin-top:0.25rem;font-size:0.875rem;color:#6b7280">${escapeHtml(row.description)}</p>` : ''}
      ${pillarLink}
      <div style="margin-top:1rem">${body}</div>
    </div>`
}

function buildPreviewHtml(
  payload: PreviewPayload,
  systems: Record<string, PreviewSystem[]>,
): string {
  const { hero, pillars, systems: systemsCopy, contact, footer } = payload
  const cssVars = getThemeCssVars(payload.theme)
  const fontVar = getThemeFontVar(payload.theme)
  const fontFamily = FONT_FAMILY_MAP[payload.theme.font]

  const cssVarStyle = Object.entries(cssVars)
    .map(([k, v]) => `${k}: ${v}`)
    .join('; ')

  const contactEmail = footer.contactEmail?.trim() || ''
  const replyTime = contact.replyTime.trim()
  const privacyHref = safeHref(contact.privacyUrl)

  // Every enabled system, in category order then the uncategorised ones
  const categoryKeys = [...SYSTEM_CATEGORIES, 'other']
  const orderedKeys = [
    ...categoryKeys.filter((key) => key in systems),
    ...Object.keys(systems).filter((key) => !categoryKeys.includes(key)),
  ]
  const allSystems = orderedKeys.flatMap((key) => systems[key] ?? [])

  // Hero status line (the arc's legend)
  const statusLine = allSystems.length === 0
    ? escapeHtml(hero.legend.liveNone)
    : escapeHtml([
      fill(hero.legend.total, {
        total: allSystems.length,
        systems: allSystems.length === 1 ? systemsCopy.status.one : systemsCopy.status.many,
      }),
      countParts(payload, allSystems).join(', '),
    ].join(' '))

  // Hero contact form (static in the preview)
  const formField = (id: string, label: string, placeholder: string, multiline = false) => `
    <label for="pv-${id}" style="display:block;margin-top:0.75rem;font-size:0.875rem;font-weight:700;color:#374151">${escapeHtml(label)}<span aria-hidden="true"> *</span></label>
    ${multiline
      ? `<textarea id="pv-${id}" disabled placeholder="${escapeHtml(placeholder)}" style="display:block;width:100%;margin-top:0.25rem;min-height:5rem;border:1px solid #d1d5db;border-radius:0.5rem;padding:0.5rem"></textarea>`
      : `<input id="pv-${id}" disabled placeholder="${escapeHtml(placeholder)}" style="display:block;width:100%;margin-top:0.25rem;border:1px solid #d1d5db;border-radius:0.5rem;padding:0.5rem" />`}`

  const formNotes = [
    `<span>${escapeHtml(contact.form.requiredNote)}</span>`,
    replyTime ? `<span>${escapeHtml(fill(contact.form.replyNote, { replyTime }))}</span>` : '',
    privacyHref && contact.form.privacyLinkText
      ? `<span>${escapeHtml(contact.form.privacyLead)} ${linkOrText(privacyHref, contact.form.privacyLinkText, 'color:#ffffff;font-weight:700')}</span>`
      : '',
  ].filter(Boolean).join(' · ')

  const heroFormHtml = `
    <div style="margin:2rem auto 0;max-width:32rem;text-align:left">
      <form aria-labelledby="pv-talk" style="background:#ffffff;color:#1f2937;border-radius:1rem;padding:1.5rem">
        <h2 id="pv-talk" style="font-size:1.25rem;font-weight:800">${escapeHtml(contact.form.heading)}</h2>
        ${formField('name', contact.form.nameLabel, contact.form.namePlaceholder)}
        ${formField('email', contact.form.emailLabel, contact.form.emailPlaceholder)}
        ${formField('message', contact.form.messageLabel, contact.form.messagePlaceholder, true)}
        <button type="button" disabled style="margin-top:1rem;width:100%;border:0;border-radius:9999px;padding:0.75rem;background:var(--dxt-secondary);color:#ffffff;font-weight:700">${escapeHtml(contact.form.submit)}</button>
      </form>
      <p style="margin-top:0.75rem;font-size:0.875rem;color:#cbd5e1;text-align:center">${formNotes}</p>
    </div>`

  // Systems: one row per pillar (by its category), then a catch-all row for
  // systems whose category no pillar claims
  const claimed = new Set(pillars.items.map((item) => item.category).filter((c): c is NonNullable<typeof c> => c !== null))
  const pillarRows = pillars.items.map((item) =>
    buildSystemRow(payload, item, item.category ? systems[item.category] ?? [] : []),
  )
  const otherSystems = orderedKeys
    .filter((key) => !claimed.has(key as (typeof SYSTEM_CATEGORIES)[number]))
    .flatMap((key) => systems[key] ?? [])
  const otherRow = otherSystems.length > 0
    ? buildSystemRow(payload, { title: pillars.otherHeading }, otherSystems)
    : ''

  const systemsHtml = `<section id="systems" style="padding:4rem 0">
      <div style="max-width:80rem;margin:0 auto;padding:0 1rem">
        <h2 style="font-size:1.875rem;font-weight:bold;color:#1f2937">${escapeHtml(systemsCopy.heading)}</h2>
        <p style="margin-top:0.75rem;font-size:1rem;color:#6b7280">${escapeHtml(systemsCopy.subtitle)}</p>
        <p style="margin-top:1rem;font-size:0.875rem;color:#374151">${escapeHtml(systemsCopy.signedOutNote)} <a href="#" style="font-weight:700;color:#1f2937">${escapeHtml(footer.nav.signIn)}</a></p>
        <div style="margin-top:2rem">
          ${allSystems.length === 0
            ? `<p style="font-size:1rem;color:#6b7280">${escapeHtml(systemsCopy.empty)} <a href="#contact" style="font-weight:600;color:#1f2937">${escapeHtml(systemsCopy.emptyLink)}</a></p>`
            : ''}
          ${pillarRows.join('')}
          ${otherRow}
        </div>
      </div>
    </section>`

  // Closing contact section
  const contactHtml = `<section id="contact" style="background:#f8fafc;padding:4rem 0">
      <div style="max-width:48rem;margin:0 auto;padding:0 1rem;text-align:center">
        <h2 style="font-size:1.875rem;font-weight:bold;color:#1f2937">${escapeHtml(contact.heading)}</h2>
        <p style="margin-top:0.75rem;font-size:1rem;color:#4b5563">${escapeHtml(contact.lead)}</p>
        ${contactEmail
          ? `<p style="margin-top:0.75rem;font-size:1rem;color:#4b5563">${escapeHtml(contact.emailLead)} <a href="mailto:${escapeHtml(contactEmail)}" style="font-weight:700;color:#1f2937">${escapeHtml(contactEmail)}</a></p>`
          : ''}
      </div>
    </section>`

  // Footer
  const navHtml = `<a href="#systems" style="color:inherit;text-decoration:none">${escapeHtml(footer.nav.systems)}</a>
      <a href="#contact" style="color:inherit;text-decoration:none">${escapeHtml(footer.nav.contact)}</a>`

  const footerLinkItems = footer.links.map((link) =>
    linkOrText(link.url, link.label, 'font-size:0.875rem;color:#94a3b8;text-decoration:none'),
  )
  if (privacyHref && footer.privacyLinkText) {
    footerLinkItems.push(linkOrText(privacyHref, footer.privacyLinkText, 'font-size:0.875rem;color:#94a3b8;text-decoration:none'))
  }
  const footerLinksHtml = footerLinkItems.length > 0
    ? `<nav style="display:flex;gap:1.5rem;justify-content:center">${footerLinkItems.join('')}</nav>`
    : ''

  const signInHelpHtml = contactEmail
    ? `${escapeHtml(footer.signInHelp)} <a href="mailto:${escapeHtml(contactEmail)}" style="color:var(--dxt-accent);text-decoration:none">${escapeHtml(contactEmail)}</a>`
    : `${escapeHtml(footer.signInHelpNoEmail)} <a href="#contact" style="color:var(--dxt-accent);text-decoration:none">${escapeHtml(footer.signInHelpLink)}</a>`

  const googleFontsUrl = GOOGLE_FONTS_URL[payload.theme.font]

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Preview - ${escapeHtml(hero.title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="${googleFontsUrl}" rel="stylesheet" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    :root { ${cssVarStyle}; --font-sans: ${fontVar}; }
    body { font-family: ${fontFamily}; padding-top: 40px; color: #1f2937; }
  </style>
</head>
<body>
  <!-- Preview Banner -->
  <div style="position:fixed;top:0;left:0;right:0;z-index:9999;background:#f59e0b;color:#000;text-align:center;padding:8px;font-weight:bold;">
    PREVIEW - Not Published
  </div>

  <!-- Header -->
  <header style="position:sticky;top:40px;z-index:50;border-bottom:1px solid rgba(229,231,235,0.5);background:rgba(255,255,255,0.8);backdrop-filter:blur(12px)">
    <div style="max-width:80rem;margin:0 auto;display:flex;height:76px;align-items:center;justify-content:space-between;padding:0 1rem">
      ${payload.theme.logoUrl
        ? `<img src="${escapeHtml(payload.theme.logoUrl)}" alt="Platform Logo" style="height:40px;width:auto" />`
        : `<span style="font-size:1.125rem"><strong>D</strong><strong style="color:var(--dxt-primary)">x</strong><strong>T</strong> <span style="color:#4b5563">${escapeHtml(footer.descriptor)}</span></span>`
      }
      <nav style="display:flex;gap:1.5rem;font-size:0.875rem;font-weight:700;color:#374151">
        ${navHtml}
        <a href="#" style="color:inherit;text-decoration:none">${escapeHtml(footer.nav.signIn)}</a>
      </nav>
    </div>
  </header>

  <main>
    <!-- Hero Section -->
    <section style="background:linear-gradient(to bottom right,#0f172a,#1e293b,#0f172a);padding:4rem 0 6rem;text-align:center">
      <div style="max-width:48rem;margin:0 auto;padding:0 1rem">
        <h1 style="font-weight:bold;color:white;font-size:2.5rem">${escapeHtml(hero.statement || hero.title)}</h1>
        <p style="margin-top:1.5rem;font-size:1.125rem;color:#cbd5e1;line-height:1.75"><strong style="color:#ffffff">${escapeHtml(hero.subtitle)}</strong> · ${escapeHtml(hero.description)}</p>
        <p style="margin-top:1rem;font-size:0.875rem;color:#cbd5e1">${statusLine}</p>
        ${heroFormHtml}
      </div>
    </section>

    ${systemsHtml}
    ${contactHtml}
  </main>

  <!-- Footer -->
  <footer style="background:#0f172a;padding:2.5rem 0">
    <div style="max-width:80rem;margin:0 auto;padding:0 1rem;text-align:center">
      <span style="font-size:0.875rem">
        <strong style="color:#e2e8f0">D</strong><strong style="color:var(--dxt-primary)">x</strong><strong style="color:#e2e8f0">T</strong>
        <span style="color:#94a3b8"> ${escapeHtml(footer.descriptor)}</span>
      </span>
      <nav style="margin-top:1rem;display:flex;gap:1.5rem;justify-content:center;font-size:0.875rem;color:#cbd5e1">${navHtml}</nav>
      <div style="margin-top:1.25rem">${footerLinksHtml}</div>
      <p style="margin-top:1.25rem;font-size:0.875rem;color:#94a3b8">${signInHelpHtml}</p>
      <p style="margin-top:1.25rem;font-size:0.75rem;color:#94a3b8">&copy; ${escapeHtml(footer.copyright)}</p>
    </div>
  </footer>
</body>
</html>`
}

export async function POST(request: Request) {
  const auth = await requireApiAuth('admin')
  if (isAuthError(auth)) return auth

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { data: null, error: { message: 'Invalid JSON body', code: ErrorCode.VALIDATION_ERROR } },
      { status: 400 },
    )
  }

  const parsed = previewPayloadSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { data: null, error: { message: 'Invalid preview payload', code: ErrorCode.VALIDATION_ERROR } },
      { status: 400 },
    )
  }

  try {
    const systems = await getEnabledSystemsByCategory()
    const html = buildPreviewHtml(parsed.data, systems)
    return NextResponse.json({ data: html, error: null })
  } catch {
    return NextResponse.json(
      { data: null, error: { message: 'Failed to render preview', code: ErrorCode.INTERNAL_ERROR } },
      { status: 500 },
    )
  }
}
