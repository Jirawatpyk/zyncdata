import type { Metadata } from 'next'
import { getLandingPageContent } from '@/lib/content/queries'
import { buildLandingMetadata } from '@/lib/content/metadata'
import { getLandingViewer } from '@/lib/auth/queries'
import { getEnabledSystemUrlKeys, getLandingSystems } from '@/lib/systems/landing'
import { hideSystemPillarLinks } from '@/lib/systems/pillar-links'
import ClosingSection from './_components/ClosingSection'
import Hero from './_components/Hero'
import SystemsSection from './_components/SystemsSection'
import { renderClock, snapCheckTimes } from './_components/check-age'

export const revalidate = 60

export async function generateMetadata(): Promise<Metadata> {
  return buildLandingMetadata(await getLandingPageContent())
}

export default async function Home() {
  // content and viewer are React.cache()d (shared with the layout); systems are read once here.
  // Signed in means sign-in is complete (MFA included): an aal1 session gets no system URLs.
  const [content, viewer] = await Promise.all([getLandingPageContent(), getLandingViewer()])
  const isAuthenticated = !!viewer
  // One health-check run reads as one time everywhere (hero, cards, pills): every check within
  // 5 minutes of the newest is snapped to it, once, here
  const systems = snapCheckTimes(await getLandingSystems({ isAuthenticated }))
  // Signed out: a pillar link that points at a system's own address is dropped here, on the
  // server, so neither it nor the raw system URLs reach the HTML or the RSC payload
  const pillars = isAuthenticated
    ? content.pillars
    : { ...content.pillars, items: hideSystemPillarLinks(content.pillars.items, await getEnabledSystemUrlKeys()) }
  const renderedAt = renderClock()

  return (
    <>
      <main id="main-content">
        <Hero
          hero={content.hero}
          systems={content.systems}
          contact={content.contact}
          contactEmail={content.footer.contactEmail}
          landingSystems={systems}
          isAuthenticated={isAuthenticated}
          renderedAt={renderedAt}
        />
        <SystemsSection
          systems={content.systems}
          pillars={pillars}
          landingSystems={systems}
          isAuthenticated={isAuthenticated}
          signInLabel={content.footer.nav.signIn}
          renderedAt={renderedAt}
        />
        <ClosingSection contact={content.contact} contactEmail={content.footer.contactEmail} />
      </main>
    </>
  )
}
