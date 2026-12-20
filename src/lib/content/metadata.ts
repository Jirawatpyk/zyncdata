import type { Metadata } from 'next'
import type { LandingPageContent } from '@/lib/content/queries'
import { toPlainText } from '@/lib/content/plain-text'

/**
 * Landing page metadata from CMS copy.
 * Title: "<hero.title> | <hero.statement>" (the site name, then the H1 statement without its
 * closing full stop); just one of them when the other is empty. Description: hero.description
 * as plain text (older rows may still hold rich-text HTML).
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
