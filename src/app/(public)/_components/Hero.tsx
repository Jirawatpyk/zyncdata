import { Fragment } from 'react'
import Link from 'next/link'
import type { HeroContent, SystemsContent } from '@/lib/validations/content'
import type { LandingSystem } from '@/lib/systems/landing'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import HeroHub, { type HubSystem } from './HeroHub'
import HeroPhoto from './HeroPhoto'
import CheckAge from './CheckAge'
import LogoFallback from './LogoFallback'
import { checkAge, latestCheck } from './check-age'
import { dxButton } from './dx-button'
import { fillTemplate } from '@/lib/content/fill-template'
import { toPlainText } from '@/lib/content/plain-text'
import { heroLegend, heroWords, type LegendMark } from './hero-text'
import { CLOSING_HEADING_ID, HERO_SECTION_ID, HERO_TITLE_ID, SYSTEMS_SECTION_ID } from './landing-ids'

export interface HeroProps {
  hero: HeroContent
  /** systems.* copy: status words */
  systems: SystemsContent
  /** Enabled systems from getLandingSystems (`url` only when signed in; the hero never renders one) */
  landingSystems: LandingSystem[]
  isAuthenticated: boolean
  /** The server's clock (ms) for check times; client islands refresh from it */
  renderedAt: number
}

/** Legend marks, each drawn like its node */
const MARK_CLASS: Record<LegendMark, string> = {
  online: 'mk mk-on',
  offline: 'mk mk-off',
  unknown: 'mk mk-unk',
  soon: 'mk mk-soon',
}

/** The two hero actions: a white pill (primary) and a white outline pill (secondary), 52px */
const ACTION_SIZE = 'prs h-[52px] px-7 has-[>svg]:px-7 text-lg'
const PRIMARY = dxButton({ variant: 'dxInverse', className: ACTION_SIZE })
const SECONDARY = dxButton({ variant: 'dxOutlineDark', className: ACTION_SIZE })

/**
 * The hero (#top): the H1, the description and the live status legend, the system hub (HeroHub:
 * one DxT core with a beam to each real system, the focal element), then two actions. Primary:
 * "Sign in" (signed out, to the sign-in page) or "Your systems" (signed in, to #systems, where the
 * cards open the systems). Secondary, both states: "Talk to DxT", to the contact section's heading
 * (#contact-h, focusable), which holds the page's only contact form.
 *
 * Layout (landing.css): >= 1024 two columns, the text and actions vertically centred beside the
 * hub ring on the right; below 1024 one centred column with the hub fan above the text. No systems
 * (.h0): one centred column, no hub. Signed in or out, the layout is the same.
 * Server Component: the hub gets only { id, name, status, description, lastCheckedAt, logo } per
 * system, and the hero renders no system URL, signed in or out.
 */
export default function Hero({ hero, systems: systemsCopy, landingSystems, isAuthenticated, renderedAt }: HeroProps) {
  const status = systemsCopy.status
  const statuses = landingSystems.map((s) => s.status)
  const words = heroWords(hero.statement)
  const lastAt = latestCheck(landingSystems)
  const lastT = lastAt ? checkAge(lastAt, renderedAt) : null
  const legend = heroLegend(
    statuses,
    { legend: hero.legend, status },
    lastAt && lastT
      ? { at: lastAt, text: fillTemplate(hero.legend.lastCheck, { t: lastT }) }
      : null,
  )

  // The hub's props: never a url
  const hubSystems: HubSystem[] = landingSystems.map((s) => ({
    id: s.id,
    name: s.name,
    status: s.status,
    description: s.description ?? '',
    lastCheckedAt: s.lastCheckedAt,
    logo: s.logoUrl,
  }))
  const N = landingSystems.length

  return (
    <section
      id={HERO_SECTION_ID}
      aria-labelledby={HERO_TITLE_ID}
      className={cn('htop', N === 0 && 'h0')}
    >
      {/* The background photograph and its overlays, behind everything below */}
      <HeroPhoto />
      {/* Hub logos that fail to load fall back to their monograms (one island per section) */}
      <LogoFallback scopeId={HERO_SECTION_ID} />
      <div className="hin">
        <div className="htext">
          {/* The H1 is hero.statement; screen readers get it whole, the rising words are hidden from them */}
          <h1 id={HERO_TITLE_ID} className="h1">
            <span className="sr">{hero.statement}</span>
            <span aria-hidden="true">
              {words.map((w, i) => (
                <Fragment key={i}>
                  <span className="wd" style={{ animationDelay: `${w.delay}ms` }}>
                    {w.w}
                  </span>
                  {w.sp}
                </Fragment>
              ))}
            </span>
          </h1>
          {/* hero.subtitle runs in at the start of the description; the accent dot is a separator only */}
          <p className="hsub">
            <strong>{hero.subtitle}</strong>
            <span className="sr">. </span>
            <span aria-hidden="true" className="hdot" />
            {toPlainText(hero.description)}
          </p>
          {/* Live status that doubles as the hub's legend: online leads, the rest is quiet */}
          <p className="hleg">
            {legend.map((g, i) =>
              g.kind === 'lastCheck' ? (
                <span key={i} className="lgi lg-q">
                  <span aria-hidden="true" className={cn('mk mk-rule lsep', g.narrow && 'lsepw')} />
                  <CheckAge
                    template={g.template}
                    staleTemplate={hero.legend.stale}
                    at={g.at}
                    renderedAt={renderedAt}
                  />
                </span>
              ) : (
                <span key={i} className={cn('lgi', g.lead ? 'lg-lead' : 'lg-q')}>
                  {g.mark && <span aria-hidden="true" className={MARK_CLASS[g.mark]} />}
                  {g.text}
                  {g.sep && <span className="sr">{g.sep}</span>}
                </span>
              ),
            )}
          </p>
        </div>

        {N > 0 && (
          <div className="hhub">
            <HeroHub
              systems={hubSystems}
              copy={{
                label: hero.arc.label,
                focusText: hero.arc.focusText,
                more: hero.hub.more,
                moreAria: hero.hub.moreAria,
                status,
              }}
            />
          </div>
        )}

        <div className="hact">
          <div className="hcta">
            {isAuthenticated ? (
              <Button asChild className={PRIMARY}>
                <a href={`#${SYSTEMS_SECTION_ID}`}>{hero.actions.mySystems}</a>
              </Button>
            ) : (
              <Button asChild className={PRIMARY}>
                <Link href="/auth/login" prefetch={false}>
                  {hero.actions.signIn}
                </Link>
              </Button>
            )}
            <Button asChild className={SECONDARY}>
              <a href={`#${CLOSING_HEADING_ID}`}>{hero.actions.talk}</a>
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
