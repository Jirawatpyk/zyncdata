import { NextResponse } from 'next/server'
import { requireApiAuth, isAuthError } from '@/lib/auth/guard'
import { getEnabledSystems } from '@/lib/systems/queries'
import { toLandingStatus, type LandingStatus } from '@/lib/systems/landing'
import { groupSystemRows, pillarLinkText, rowMeta, type SystemsRow } from '@/lib/systems/rows'
import { hideSystemPillarLinks, systemUrlKeys } from '@/lib/systems/pillar-links'
import { fillTemplate } from '@/lib/content/fill-template'
import { safeHttpsUrl, safeLinkHref } from '@/lib/content/safe-link'
import { getThemeCssVars, getThemeFontVar } from '@/lib/content/theme-provider'
import { toPlainText } from '@/lib/content/plain-text'
import {
  heroContentSchema,
  pillarsContentSchema,
  systemsContentSchema,
  contactContentSchema,
  themeContentSchema,
  footerAppSchema,
  FONT_FAMILY_MAP,
  GOOGLE_FONTS_URL,
} from '@/lib/validations/content'
import { ErrorCode } from '@/lib/errors/codes'
import { z } from 'zod'

// The payload is the saved draft from the React Query cache, read with the same lenient
// schemas as the landing (blank copy falls back to its default). Footer uses the camelCase app
// shape (already transformed by footerContentSchema). Contact prefaults so a client cached
// before the contact section existed still previews.
const previewPayloadSchema = z.object({
  hero: heroContentSchema,
  pillars: pillarsContentSchema,
  footer: footerAppSchema,
  systems: systemsContentSchema,
  contact: contactContentSchema.prefault({}),
  theme: themeContentSchema,
})

type PreviewPayload = z.infer<typeof previewPayloadSchema>

/** What the preview needs to know about a system (no URL: the preview shows the signed-out page) */
interface PreviewSystem {
  name: string
  description: string | null
  status: LandingStatus
  category: string | null
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

/**
 * Href for the preview iframe (which allows scripts): the landing's link rule (https URLs and
 * safe same-site paths), so a stored `javascript:` link can never run. Null = plain text.
 */
function linkOrText(url: string | null | undefined, label: string, style: string): string {
  const href = safeLinkHref(url)
  return href
    ? `<a href="${escapeHtml(href)}" style="${style}">${escapeHtml(label)}</a>`
    : `<span style="${style}">${escapeHtml(label)}</span>`
}

/** The status word on a card (cards are online, offline or status unknown) */
function cardStatusWord(status: LandingStatus, words: PreviewPayload['systems']['status']): string {
  if (status === 'online') return words.online
  if (status === 'offline') return words.offline
  return words.unknown
}

/** The hero status line: '{total} {systems}:' then each non-zero count, in the landing legend's order */
function heroStatusLine(payload: PreviewPayload, systems: PreviewSystem[]): string {
  const { hero, systems: copy } = payload
  const N = systems.length
  if (N === 0) return hero.legend.liveNone
  const counts = ([
    ['online', 'online'],
    ['offline', 'offline'],
    [null, 'unknown'],
    ['coming_soon', 'soon'],
  ] as const)
    .map(([status, key]) => ({ key, n: systems.filter((sys) => sys.status === status).length }))
    .filter(({ n }) => n > 0)
    .map(({ key, n }) => fillTemplate(copy.status.count[key], { n }))
  return `${fillTemplate(hero.legend.total, { total: N, systems: N === 1 ? copy.status.one : copy.status.many })} ${counts.join(', ')}`
}

/** One business-line row, grouped and ordered exactly as the landing (groupSystemRows) */
function buildSystemRow(payload: PreviewPayload, row: SystemsRow<PreviewSystem>, totalSystems: number): string {
  const { systems: copy, pillars } = payload // pillars copy only; row.pillar is already filtered
  const pillar = row.pillar
  const url = safeHttpsUrl(pillar?.url)
  const pillarLink = pillar && url
    ? `<p style="margin-top:0.5rem">${linkOrText(url, pillarLinkText(url, pillar.linkLabel, pillars.visit), 'font-size:0.875rem;font-weight:600;color:#1f2937')}</p>`
    : ''
  const meta = rowMeta(row, copy.status)

  const cards = row.cards.length > 0 ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:1rem">
        ${row.cards.map((sys) => `
          <div style="border:1px solid #e5e7eb;border-radius:0.75rem;padding:1.25rem">
            <h4 style="font-weight:600;color:#1f2937">${escapeHtml(sys.name)}</h4>
            <p style="font-size:0.75rem;font-weight:600;color:#374151;margin-top:0.25rem">${escapeHtml(cardStatusWord(sys.status, copy.status))}</p>
            ${sys.description ? `<p style="font-size:0.875rem;color:#6b7280;margin-top:0.5rem">${escapeHtml(sys.description)}</p>` : ''}
            ${sys.status !== 'offline' ? `<p style="font-size:0.875rem;font-weight:600;color:#1f2937;margin-top:0.75rem">${escapeHtml(copy.signInCta)}</p>` : ''}
          </div>
        `).join('')}
      </div>` : ''
  const chips = row.soon.length > 0 ? `<div style="margin-top:1rem">
        <p style="font-size:0.75rem;font-weight:600;color:#374151;text-transform:uppercase;letter-spacing:0.05em">${escapeHtml(pillars.pipelineLabel)}</p>
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;margin-top:0.5rem">
          ${row.soon.map((sys) => `<span style="border:1px solid #e5e7eb;border-radius:9999px;padding:0.25rem 0.75rem;font-size:0.875rem">${escapeHtml(sys.name)}</span>`).join('')}
        </div>
      </div>` : ''
  // As on the landing: a row with no systems says so only while other rows have some (with
  // none at all, the section shows one empty state instead)
  const empty = row.total === 0 && totalSystems > 0
    ? `<p style="font-size:0.875rem;color:#6b7280">${escapeHtml(pillars.emptyText)} <a href="#contact" style="font-weight:600;color:#1f2937">${escapeHtml(pillars.emptyLink)}</a></p>`
    : ''

  return `
    <div style="border-top:1px solid #e5e7eb;padding:2rem 0">
      <h3 style="font-size:1.25rem;font-weight:700;color:#1f2937">${escapeHtml(row.title)}</h3>
      ${meta ? `<p style="margin-top:0.25rem;font-size:0.875rem;color:#6b7280">${escapeHtml(meta)}</p>` : ''}
      ${pillar?.description ? `<p style="margin-top:0.25rem;font-size:0.875rem;color:#6b7280">${escapeHtml(pillar.description)}</p>` : ''}
      ${pillarLink}
      <div style="margin-top:1rem">${cards}${chips}${empty}</div>
    </div>`
}

/**
 * The preview shows the signed-out page, so it hides the same pillar links the signed-out landing
 * does: those whose URL is an enabled system's (`systemUrlKeys` of the raw system URLs, which stay
 * on the server).
 */
function buildPreviewHtml(payload: PreviewPayload, allSystems: PreviewSystem[], systemKeys: ReadonlySet<string>): string {
  const { hero, systems: systemsCopy, contact, footer } = payload
  const pillars = { ...payload.pillars, items: hideSystemPillarLinks(payload.pillars.items, systemKeys) }
  const cssVars = getThemeCssVars(payload.theme)
  const fontVar = getThemeFontVar(payload.theme)
  const fontFamily = FONT_FAMILY_MAP[payload.theme.font]

  const cssVarStyle = Object.entries(cssVars)
    .map(([k, v]) => `${k}: ${v}`)
    .join('; ')

  const contactEmail = footer.contactEmail?.trim() || ''
  const replyTime = contact.replyTime.trim()
  const privacyHref = safeLinkHref(contact.privacyUrl)

  // Hero status line (the arc's legend)
  const statusLine = escapeHtml(heroStatusLine(payload, allSystems))

  // Hero contact form (static in the preview)
  const formField = (id: string, label: string, placeholder: string, multiline = false) => `
    <label for="pv-${id}" style="display:block;margin-top:0.75rem;font-size:0.875rem;font-weight:700;color:#374151">${escapeHtml(label)}<span aria-hidden="true"> *</span></label>
    ${multiline
      ? `<textarea id="pv-${id}" disabled placeholder="${escapeHtml(placeholder)}" style="display:block;width:100%;margin-top:0.25rem;min-height:5rem;border:1px solid #d1d5db;border-radius:0.5rem;padding:0.5rem"></textarea>`
      : `<input id="pv-${id}" disabled placeholder="${escapeHtml(placeholder)}" style="display:block;width:100%;margin-top:0.25rem;border:1px solid #d1d5db;border-radius:0.5rem;padding:0.5rem" />`}`

  const formNotes = [
    `<span>${escapeHtml(contact.form.requiredNote)}</span>`,
    replyTime ? `<span>${escapeHtml(fillTemplate(contact.form.replyNote, { replyTime }))}</span>` : '',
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

  // Systems: the landing's rows (one per pillar by its category, then the catch-all row)
  const rowsHtml = groupSystemRows(pillars.items, allSystems, pillars.otherHeading)
    .map((row) => buildSystemRow(payload, row, allSystems.length))
    .join('')

  const systemsHtml = `<section id="systems" style="padding:4rem 0">
      <div style="max-width:80rem;margin:0 auto;padding:0 1rem">
        <h2 style="font-size:1.875rem;font-weight:bold;color:#1f2937">${escapeHtml(systemsCopy.heading)}</h2>
        <p style="margin-top:0.75rem;font-size:1rem;color:#6b7280">${escapeHtml(systemsCopy.subtitle)}</p>
        <p style="margin-top:1rem;font-size:0.875rem;color:#374151">${escapeHtml(systemsCopy.signedOutNote)} <a href="#" style="font-weight:700;color:#1f2937">${escapeHtml(footer.nav.signIn)}</a></p>
        <div style="margin-top:2rem">
          ${allSystems.length === 0
            ? `<p style="font-size:1rem;color:#6b7280">${escapeHtml(systemsCopy.empty)} <a href="#contact" style="font-weight:600;color:#1f2937">${escapeHtml(systemsCopy.emptyLink)}</a></p>`
            : ''}
          ${rowsHtml}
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
        <p style="margin-top:1.5rem;font-size:1.125rem;color:#cbd5e1;line-height:1.75"><strong style="color:#ffffff">${escapeHtml(hero.subtitle)}</strong> · ${escapeHtml(toPlainText(hero.description))}</p>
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
    const enabled = await getEnabledSystems()
    const systems: PreviewSystem[] = enabled.map((sys) => ({
      name: sys.name,
      description: sys.description,
      status: toLandingStatus(sys.status),
      category: sys.category,
    }))
    const html = buildPreviewHtml(parsed.data, systems, systemUrlKeys(enabled.map((sys) => sys.url)))
    return NextResponse.json({ data: html, error: null })
  } catch {
    return NextResponse.json(
      { data: null, error: { message: 'Failed to render preview', code: ErrorCode.INTERNAL_ERROR } },
      { status: 500 },
    )
  }
}
