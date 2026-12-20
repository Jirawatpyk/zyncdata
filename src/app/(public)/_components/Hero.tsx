import { Fragment } from 'react'
import type { ContactContent, HeroContent, SystemsContent } from '@/lib/validations/content'
import type { LandingSystem } from '@/lib/systems/landing'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import ContactForm from './ContactForm'
import HeroHub, { type HubSystem } from './HeroHub'
import HeroPhoto from './HeroPhoto'
import CheckAge from './CheckAge'
import LogoFallback from './LogoFallback'
import LogoFrame from './LogoFrame'
import { checkAge, latestCheck } from './check-age'
import { fillTemplate } from '@/lib/content/fill-template'
import { toPlainText } from '@/lib/content/plain-text'
import { heroLegend, heroWords, type LegendMark } from './hero-text'
import { statusWord } from './system-status'
import { HERO_SECTION_ID, HERO_TITLE_ID, MINE_HEADING_ID, SYSTEMS_SECTION_ID } from './landing-ids'

export interface HeroProps {
  hero: HeroContent
  /** systems.* copy: status words, counts, newTab */
  systems: SystemsContent
  /** contact.* copy for the hero form (signed out) */
  contact: ContactContent
  /** footer.contactEmail (the form's error copy links to it when set) */
  contactEmail?: string
  /** Enabled systems from getLandingSystems: `url` only when signed in */
  landingSystems: LandingSystem[]
  isAuthenticated: boolean
  /** The server's clock (ms) for check times; client islands refresh from it */
  renderedAt: number
}

/** Online and status unknown open the system (comp `canOpen`); offline is inert */
const canOpen = (s: LandingSystem) => s.status === 'online' || s.status === null

/** Legend marks, each drawn like its node */
const MARK_CLASS: Record<LegendMark, string> = {
  online: 'mk mk-on',
  offline: 'mk mk-off',
  unknown: 'mk mk-unk',
  soon: 'mk mk-soon',
}

/**
 * The hero (#top): the H1, the description and the live status legend, the system hub (HeroHub:
 * one DxT core with a beam to each real system), then the hero contact form (signed out) or the
 * visitor's own systems (signed in, #your-systems).
 *
 * Layout (landing.css): >= 1024 two columns, text and form/panel on the left, the hub on the right;
 * below 1024 one centred column with the hub above the text (signed in, the hub is hidden there:
 * the panel already lists every system). No systems: one centred column, no hub.
 * Server Component: the hub gets only { id, name, status, description, lastCheckedAt, logo } per
 * system, never a URL.
 */
export default function Hero({
  hero,
  systems: systemsCopy,
  contact,
  contactEmail,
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

  // Signed in: one pill per system the visitor can reach (every system with a URL; coming-soon
  // systems carry none), openable ones first (comp `mineItems`). Online and status unknown open the
  // system in a new tab; offline is a flat, inert pill that still shows its status.
  const mine = isAuthenticated
    ? landingSystems
        .filter((s) => s.status !== 'coming_soon' && !!s.url)
        .map((s) => ({ s, open: canOpen(s) }))
        .sort((a, b) => Number(b.open) - Number(a.open))
    : []
  const email = contactEmail?.trim() ?? ''

  return (
    <section
      id={HERO_SECTION_ID}
      aria-labelledby={HERO_TITLE_ID}
      className={cn('htop', N === 0 && 'h0', isAuthenticated && 'h-in')}
    >
      {/* The background photograph and its overlays, behind everything below */}
      <HeroPhoto />
      {/* Hub and "Your systems" logos that fail to load fall back to their monograms (one island per section) */}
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
          {isAuthenticated ? (
            <div className="light fslot-h">
              <Card
                id="your-systems"
                className="fw mine rounded-[32px] border-0 gap-0 py-0 shadow-none px-[18px] pt-[18px] pb-5 text-left"
              >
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
                    {mine.map(({ s, open }) => {
                      // ids unique to the hero (the #systems cards own sy-<id>-*)
                      const nameId = `my-${s.id}-n`
                      const statusId = `my-${s.id}-st`
                      // the cards' frame; LogoFallback swaps a failing logo for the monogram
                      const logo = <LogoFrame name={s.name} logo={s.logoUrl} />
                      const offline = s.status === 'offline'
                      const text = (
                        <span className="pn">
                          <span id={nameId} className="pnm">
                            {s.name}
                          </span>
                          <span id={statusId} className={cn('pst', offline && 'pst-off')}>
                            <span
                              className={cn(
                                'pdot',
                                offline && 'd-off',
                                s.status === null && 'd-unk',
                              )}
                            />
                            {/* the word only: the legend carries the check time */}
                            <span className="psw">{statusWord(s.status, status)}</span>
                          </span>
                        </span>
                      )
                      if (!open) {
                        // Offline: flat and inert; named by its name and status line
                        return (
                          <li key={s.id} className="mli">
                            <div
                              role="group"
                              aria-labelledby={`${nameId} ${statusId}`}
                              className="pills pstill"
                            >
                              {logo}
                              {text}
                            </div>
                          </li>
                        )
                      }
                      // The link's name carries the status word (a check time frozen into an aria-label
                      // would go stale); the live status line is its description
                      const spoken = {
                        name: s.name,
                        status: statusWord(s.status, status),
                        desc: s.description ?? '',
                      }
                      return (
                        <li key={s.id} className="mli">
                          <a
                            className="pill"
                            href={s.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={fillTemplate(systemsCopy.openAria, spoken)}
                            aria-describedby={statusId}
                          >
                            <span className="sf pills">
                              {logo}
                              {text}
                              <span className="sr"> {systemsCopy.newTab}</span>
                              <svg
                                className="pa"
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="#1B2329"
                                strokeWidth="2.25"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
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
              </Card>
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
      </div>
    </section>
  )
}
