import { Fragment } from 'react'
import type { ColorScheme, ContactContent, HeroContent, SystemsContent } from '@/lib/validations/content'
import type { LandingSystem } from '@/lib/systems/landing'
import { cn } from '@/lib/utils'
import ContactForm from './ContactForm'
import HeroArc, { type ArcSystem } from './HeroArc'
import CheckAge from './CheckAge'
import { checkAge, latestCheck } from './check-age'
import { fillTemplate } from '@/lib/content/fill-template'
import { heroLegend, heroWords, type LegendMark } from './hero-text'
import { statusText, type StatusCopy } from './system-status'
import { initialOf, systemTile } from './system-tile'
import { HERO_TITLE_ID, MINE_HEADING_ID, SYSTEMS_SECTION_ID } from './landing-ids'

export interface HeroProps {
  hero: HeroContent
  /** systems.* copy: status words, counts, newTab */
  systems: SystemsContent
  /** contact.* copy for the hero form (signed out) */
  contact: ContactContent
  /** footer.contactEmail (the form's error copy links to it when set) */
  contactEmail?: string
  colorScheme: ColorScheme
  /** Enabled systems from getLandingSystems: `url` only when signed in */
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

/** Status line that refreshes its check time on the client */
function StatusLine({ system, copy, renderedAt }: { system: LandingSystem; copy: StatusCopy; renderedAt: number }) {
  const { status, lastCheckedAt } = system
  if (lastCheckedAt && (status === 'online' || status === 'offline') && checkAge(lastCheckedAt, renderedAt)) {
    return (
      <CheckAge
        template={status === 'online' ? copy.checked : copy.offChecked}
        at={lastCheckedAt}
        renderedAt={renderedAt}
      />
    )
  }
  return <>{statusText(system, copy, renderedAt)}</>
}

/**
 * The hero (#top): the AI arc as a gateway (HeroArc island) around the H1, the description,
 * the live status legend, then the hero contact form (signed out) or the visitor's own systems
 * (signed in, #your-systems). Server Component: the arc island gets only
 * { id, name, status, description, lastCheckedAt } per system, never a URL or a logo.
 */
export default function Hero({
  hero,
  systems: systemsCopy,
  contact,
  contactEmail,
  colorScheme,
  landingSystems,
  isAuthenticated,
  renderedAt,
}: HeroProps) {
  const status = systemsCopy.status
  const statuses = landingSystems.map((s) => s.status)
  const words = heroWords(hero.statement)
  const lastAt = latestCheck(landingSystems)
  const lastT = lastAt ? checkAge(lastAt, renderedAt) : null
  const legend = heroLegend(
    statuses,
    { legend: hero.legend, status },
    lastAt && lastT ? { at: lastAt, text: fillTemplate(hero.legend.lastCheck, { t: lastT }) } : null,
  )

  // The arc island's props: no url, no logo
  const arcSystems: ArcSystem[] = landingSystems.map((s) => ({
    id: s.id,
    name: s.name,
    status: s.status,
    description: s.description ?? '',
    lastCheckedAt: s.lastCheckedAt,
  }))

  // Signed in: one pill per online system, linking to its real URL (the rest are in the Systems list)
  const mine = isAuthenticated ? landingSystems.filter((s) => s.status === 'online' && !!s.url) : []
  const email = contactEmail?.trim() ?? ''

  return (
    <HeroArc
      systems={arcSystems}
      copy={{ label: hero.arc.label, focusText: hero.arc.focusText, status }}
      renderedAt={renderedAt}
    >
      <div className="hbox">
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
          {hero.description}
        </p>
        {/* Live status that doubles as the arc's legend */}
        <p className="hleg">
          {legend.map((g, i) =>
            g.kind === 'lastCheck' ? (
              <span key={i} className="lgi">
                <span aria-hidden="true" className={cn('mk mk-rule lsep', g.narrow && 'lsepw')} />
                <CheckAge template={g.template} at={g.at} renderedAt={renderedAt} />
              </span>
            ) : (
              <span key={i} className="lgi">
                {g.mark && <span aria-hidden="true" className={MARK_CLASS[g.mark]} />}
                {g.text}
                {g.sep && <span className="sr">{g.sep}</span>}
              </span>
            ),
          )}
        </p>

        {isAuthenticated ? (
          <div className="light fslot-h">
            <div id="your-systems" className="fw mine">
              <div className="mine-hd">
                <h2 id={MINE_HEADING_ID} className="mine-h">
                  {hero.mine.heading}
                </h2>
                <a className="lnk mine-all" href={`#${SYSTEMS_SECTION_ID}`}>
                  {hero.mine.all}
                </a>
              </div>
              {mine.length > 0 ? (
                <ul aria-labelledby={MINE_HEADING_ID} className="mine-ul">
                  {mine.map((s) => {
                    const logo = (
                      <>
                        {s.logoUrl && (
                          // A plain img: the arc island swaps a logo that fails to load for its initial tile
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={s.logoUrl} alt="" data-logo="" className="lg" />
                        )}
                        <span aria-hidden="true" className="lg-tile" style={systemTile(s.category, colorScheme)}>
                          {initialOf(s.name)}
                        </span>
                      </>
                    )
                    const text = (
                      <span className="pn">
                        <span className="pnm">{s.name}</span>
                        <span className="pst">
                          <span className="pdot" />
                          <span className="psw">
                            <StatusLine system={s} copy={status} renderedAt={renderedAt} />
                          </span>
                        </span>
                      </span>
                    )
                    return (
                      <li key={s.id} className="mli">
                        <a className="pill" href={s.url} target="_blank" rel="noopener noreferrer">
                          <span className="sf pills">
                            {logo}
                            {text}
                            <span className="sr"> {systemsCopy.newTab}</span>
                            <svg className="pa" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1B2329" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <path d="M7 7h10v10" />
                              <path d="M7 17 17 7" />
                            </svg>
                          </span>
                        </a>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="mine-none">{hero.mine.empty}</p>
              )}
            </div>
            <p className="fw dk fnote fnote-h mnote">
              <span>{hero.mine.contactLead}</span>
              <a className="lnk fnl" href="#contact">
                {hero.mine.contactLink}
              </a>
            </p>
          </div>
        ) : (
          <ContactForm
            source="hero"
            idPrefix="h"
            variant="hero"
            copy={{
              form: contact.form,
              replyTime: contact.replyTime,
              privacyUrl: contact.privacyUrl,
              contactEmail: email || undefined,
            }}
          />
        )}
      </div>
    </HeroArc>
  )
}
