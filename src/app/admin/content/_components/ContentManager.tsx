'use client'

import { Suspense, useState } from 'react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { contentQueryOptions } from '@/lib/admin/queries/content'
import SectionCard from './SectionCard'
import HeroEditor from './HeroEditor'
import PillarsEditor from './PillarsEditor'
import SystemsEditor from './SystemsEditor'
import ContactEditor from './ContactEditor'
import FooterEditor from './FooterEditor'
import PreviewButton from '@/app/admin/_components/PreviewButton'
import PublishButton from '@/app/admin/_components/PublishButton'

type EditingSection = 'hero' | 'pillars' | 'systems' | 'contact' | 'footer' | null

export default function ContentManager() {
  const { data: content } = useSuspenseQuery(contentQueryOptions)
  const [editingSection, setEditingSection] = useState<EditingSection>(null)

  const heroPreview = content.hero
    ? `${content.hero.statement || content.hero.title} — ${content.hero.subtitle}`
    : ''

  const pillarsPreview = content.pillars
    ? `${content.pillars.heading}: ${content.pillars.items.map((i) => i.title).join(', ')}`
    : ''

  const systemsPreview = content.systems
    ? [content.systems.heading, content.systems.subtitle].filter(Boolean).join(': ')
    : ''

  // Flags the facts DxT still has to supply, since the page hides lines built on them
  const contactPreview = content.contact
    ? [
        content.contact.heading,
        `Reply time: ${content.contact.replyTime || 'not set'}`,
        `Privacy link: ${content.contact.privacyUrl && content.contact.form.privacyLinkText ? 'set' : 'not set'}`,
      ].join(' | ')
    : ''

  const footerPreview = content.footer
    ? `${content.footer.copyright}${content.footer.contactEmail ? ` | ${content.footer.contactEmail}` : ''}`
    : ''

  return (
    <div data-testid="content-manager">
      <div className="mb-4 flex items-center gap-2 justify-end">
        <Suspense fallback={null}>
          <PublishButton />
        </Suspense>
        <PreviewButton />
      </div>
      <div className="space-y-4">
        <SectionCard
          sectionName="hero"
          title="Hero"
          preview={heroPreview}
          onEdit={() => setEditingSection('hero')}
        />
        <SectionCard
          sectionName="pillars"
          title="Pillars"
          preview={pillarsPreview}
          onEdit={() => setEditingSection('pillars')}
        />
        <SectionCard
          sectionName="systems"
          title="Systems"
          preview={systemsPreview}
          onEdit={() => setEditingSection('systems')}
        />
        <SectionCard
          sectionName="contact"
          title="Contact"
          preview={contactPreview}
          onEdit={() => setEditingSection('contact')}
        />
        <SectionCard
          sectionName="footer"
          title="Footer"
          preview={footerPreview}
          onEdit={() => setEditingSection('footer')}
        />
      </div>

      <HeroEditor
        open={editingSection === 'hero'}
        onOpenChange={(open) => !open && setEditingSection(null)}
        content={content.hero}
      />
      <PillarsEditor
        open={editingSection === 'pillars'}
        onOpenChange={(open) => !open && setEditingSection(null)}
        content={content.pillars}
      />
      <SystemsEditor
        open={editingSection === 'systems'}
        onOpenChange={(open) => !open && setEditingSection(null)}
        content={content.systems}
      />
      <ContactEditor
        open={editingSection === 'contact'}
        onOpenChange={(open) => !open && setEditingSection(null)}
        content={content.contact}
      />
      <FooterEditor
        open={editingSection === 'footer'}
        onOpenChange={(open) => !open && setEditingSection(null)}
        content={content.footer}
      />
    </div>
  )
}
