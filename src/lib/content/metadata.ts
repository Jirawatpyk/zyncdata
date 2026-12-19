import type { Metadata } from 'next'
import type { LandingPageContent } from '@/lib/content/queries'
import { stripHtml } from '@/lib/content/sanitize'

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", '#x27': "'" }

/** hero.description is rich text (TipTap HTML): reduce it to one line of plain text for meta tags */
function toPlainText(html: string): string {
  const spaced = html.replace(/<br\s*\/?>|<\/(?:p|li|h[1-6]|blockquote|pre)>/gi, ' ')
  return stripHtml(spaced)
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39|#x27);/gi, (_, e: string) => ENTITIES[e.toLowerCase()] ?? '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Landing page metadata from CMS copy.
 * Title: "<hero.title> | <hero.statement>" (the site name, then the H1 statement without its
 * closing full stop); just one of them when the other is empty. Description: hero.description
 * as plain text (it is rich text in the CMS).
 * The favicon comes from theme.faviconUrl when one is set.
 */
export function buildLandingMetadata(content: Pick<LandingPageContent, 'hero' | 'theme'>): Metadata {
  const siteName = content.hero.title.trim()
  const statement = content.hero.statement.trim().replace(/[.\u3002]+$/, '')
  const title = [siteName, statement].filter(Boolean).join(' | ') || undefined
  const description = toPlainText(content.hero.description) || undefined

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      siteName: siteName || undefined,
      type: 'website',
    },
    icons: content.theme.faviconUrl ? { icon: content.theme.faviconUrl } : undefined,
  }
}
