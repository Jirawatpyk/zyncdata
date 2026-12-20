import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'
import {
  heroContentSchema,
  pillarsContentSchema,
  systemsContentSchema,
  footerContentSchema,
  themeContentSchema,
  contactContentSchema,
  PILLARS_FALLBACK,
  CONTACT_FALLBACK,
  THEME_FALLBACK,
  type HeroContent,
  type PillarsContent,
  type SystemsContent,
  type FooterContent,
  type ThemeContent,
  type ContactContent,
} from '@/lib/validations/content'

export interface LandingPageContent {
  hero: HeroContent
  pillars: PillarsContent
  systems: SystemsContent
  contact: ContactContent
  footer: FooterContent
  theme: ThemeContent
}

// Deploy-safety fallbacks (PILLARS_FALLBACK, CONTACT_FALLBACK, THEME_FALLBACK) cover
// sections whose DB row doesn't exist yet. Keys added later (e.g. the landing redesign
// copy) are defaulted inside the schemas, so an older row still parses.
// The landing Systems section renders whatever pillar items there are.

// Wrapped in React.cache() to deduplicate DB calls within a single render pass
// (called in both public layout.tsx and page.tsx)
export const getLandingPageContent = cache(async (): Promise<LandingPageContent> => {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('landing_page_content')
    .select('section_name, content')

  if (error) throw error

  const contentMap = Object.fromEntries(
    data.map((row) => [row.section_name, row.content]),
  )

  return {
    hero: heroContentSchema.parse(contentMap.hero),
    pillars: contentMap.pillars
      ? pillarsContentSchema.parse(contentMap.pillars)
      : PILLARS_FALLBACK,
    systems: systemsContentSchema.parse(contentMap.systems),
    contact: contentMap.contact
      ? contactContentSchema.parse(contentMap.contact)
      : CONTACT_FALLBACK,
    footer: footerContentSchema.parse(contentMap.footer),
    theme: contentMap.theme
      ? themeContentSchema.parse(contentMap.theme)
      : THEME_FALLBACK,
  }
})
