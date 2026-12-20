import { Fragment, type ReactNode } from 'react'
import type { PillarsContent, SystemsContent } from '@/lib/validations/content'
import type { LandingSystem } from '@/lib/systems/landing'
import { fillTemplate } from '@/lib/content/fill-template'
import { cn } from '@/lib/utils'
import LogoFallback from './LogoFallback'
import LinePhoto, { pillarPhoto } from './LinePhoto'
import LogoFrame from './LogoFrame'
import PipelineChips from './PipelineChips'
import ScrollMotion from './ScrollMotion'
import StatusLine from './StatusLine'
import {
  CLOSING_SECTION_ID,
  SYSTEMS_HEADING_ID,
  SYSTEMS_SECTION_ID,
  systemAnchorId,
} from './landing-ids'
import { statusWord, type StatusCopy } from './system-status'
import {
  groupSystemRows,
  pillarLinkText,
  rowMeta,
  rowSlugs,
  type SystemsRow,
} from '@/lib/systems/rows'

/** The app's sign-in route; ?next= is the return target, never a system URL */
const SIGN_IN = '/auth/login'

export interface SystemsSectionProps {
  /** systems.* copy: heading, subtitle, sign-in note, empty state, aria templates, status words */
  systems: SystemsContent
  /**
   * pillars.* copy and items (business lines). Signed out, the page has already removed every
   * pillar link that points at a system (hideSystemPillarLinks).
   */
  pillars: PillarsContent
  /** Enabled systems from getLandingSystems: `url` only when signed in */
  landingSystems: LandingSystem[]
  isAuthenticated: boolean
  /** footer.nav.signIn: the sign-in link in the signed-out note */
  signInLabel: string
  /** The server's clock (ms) for check times; CheckAge refreshes them on the client */
  renderedAt: number
}

/** Return target for a signed-out card: back to this card after signing in */
export function signInHref(anchorId: string): string {
  return `${SIGN_IN}?next=${encodeURIComponent(`/#${anchorId}`)}`
}

/** The gateway rail's two sides: left in the primary, right in the accent */
const SIDES = ['l', 'r'] as const

/** A card that acts (opens the system, or signs in to it): online or status unknown */
const canOpen = (s: LandingSystem) => s.status === 'online' || s.status === null

/** Business-line icons (comp ICON): building, lightbulb, brain, gamepad; anything else is the building */
function PillarIcon({ icon }: { icon?: string }) {
  return (
    <span aria-hidden="true" className="ricon">
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="var(--a)"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {icon === 'lightbulb' ? (
          <>
            <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
            <path d="M9 18h6" />
            <path d="M10 22h4" />
          </>
        ) : icon === 'brain' ? (
          <>
            <path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z" />
            <path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z" />
            <path d="M12 5v13" />
          </>
        ) : icon === 'gamepad' ? (
          <>
            <line x1="6" x2="10" y1="11" y2="11" />
            <line x1="8" x2="8" y1="9" y2="13" />
            <line x1="15" x2="15.01" y1="12" y2="12" />
            <line x1="18" x2="18.01" y1="10" y2="10" />
            <path d="M17.32 5H6.68a4 4 0 0 0-3.978 3.59C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258A4 4 0 0 0 17.32 5z" />
          </>
        ) : (
          <>
            <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
            <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
            <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
            <path d="M10 6h4" />
            <path d="M10 10h4" />
            <path d="M10 14h4" />
            <path d="M10 18h4" />
          </>
        )}
      </svg>
    </span>
  )
}

function LockIcon({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={size === 16 ? 2.5 : 2.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="18" height="11" x="3" y="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  )
}

interface CardProps {
  system: LandingSystem
  isAuthenticated: boolean
  copy: SystemsContent
  renderedAt: number
}

/**
 * A system that exists today (online, offline, status unknown), in one of three honest
 * treatments (comp `card`): open (signed in) opens the system in a new tab; sign-in (signed
 * out) goes to sign-in with this card as the return target, never exposing the URL; offline is a
 * flat, inert card. The root carries the anchor id a hub node sends focus to.
 */
function SystemCard({ system: s, isAuthenticated, copy, renderedAt }: CardProps) {
  const id = systemAnchorId(s.id)
  const status: StatusCopy = copy.status
  const desc = s.description ?? ''
  // The link's name carries the status word only: a check time frozen into an aria-label would go
  // stale while the visible line (CheckAge) refreshes. The live line is the link's description.
  const spoken = { name: s.name, status: statusWord(s.status, status), desc }
  const describedBy = `${id}-st`
  // One frame for every logo; a missing (or failing, LogoFallback) logo shows the monogram
  const logo = <LogoFrame name={s.name} logo={s.logoUrl} />
  const statusLine = (ids: boolean) => (
    <span
      id={ids ? `${id}-st` : undefined}
      className={cn('pst', s.status === 'offline' && 'pst-off')}
    >
      <span
        className={cn('pdot', s.status === 'offline' && 'd-off', s.status === null && 'd-unk')}
      />
      <span className="psw">
        <StatusLine system={s} copy={status} renderedAt={renderedAt} />
      </span>
    </span>
  )
  const text = (ids: boolean, cta?: ReactNode) => (
    <span className="pn">
      <span id={ids ? `${id}-n` : undefined} className="pnm">
        {s.name}
      </span>
      {statusLine(ids)}
      {desc && <span className="sdesc">{desc}</span>}
      {cta}
    </span>
  )

  if (canOpen(s) && isAuthenticated && s.url) {
    return (
      <a
        id={id}
        className="pill lv scd"
        href={s.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={fillTemplate(copy.openAria, spoken)}
        aria-describedby={describedBy}
      >
        <span className="sf scf">
          {logo}
          {text(true)}
          <span className="sr"> {copy.newTab}</span>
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
    )
  }
  if (canOpen(s) && !isAuthenticated) {
    return (
      <a
        id={id}
        className="pill lv scd"
        href={signInHref(id)}
        aria-label={fillTemplate(copy.signInAria, spoken)}
        aria-describedby={describedBy}
      >
        <span className="sf scf">
          {logo}
          {text(
            true,
            <span className="scta">
              <LockIcon size={14} />
              {copy.signInCta}
            </span>,
          )}
        </span>
      </a>
    )
  }
  return (
    <div id={id} tabIndex={-1} role="group" aria-labelledby={`${id}-n ${id}-st`} className="ps">
      {logo}
      {text(true)}
    </div>
  )
}

interface ChipProps {
  system: LandingSystem
  word: string
}

/**
 * A coming-soon system as a pipeline chip: a button whose description opens in a small panel
 * (PipelineChips). It links nowhere, signed in or out (coming-soon systems carry no `url`).
 */
function PipelineChip({ system: s, word }: ChipProps) {
  const id = systemAnchorId(s.id)
  const desc = s.description ?? ''
  return (
    <li className="cli">
      <button
        type="button"
        id={id}
        className="chip prs"
        data-on="false"
        aria-label={`${s.name}, ${word}`}
        aria-describedby={desc ? `${id}-d` : undefined}
      >
        <span className="sf csf">
          <span className="cn">{s.name}</span>
          <svg
            className="chev"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#3B4A52"
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>
      {desc && (
        <span id={`${id}-d`} className="sr">
          {desc}
        </span>
      )}
    </li>
  )
}

/**
 * The Systems section (#systems, Server Component): one row per business line in CMS order, then
 * a catch-all row (pillars.otherHeading). Each row heads with its pillar (icon, title, meta line,
 * description, optional external link), then cards for the systems that exist today and
 * "In the pipeline" chips for the coming-soon ones. Signed out, no system URL is rendered: cards
 * link to sign-in with ?next= back to the card. Client islands get no system data.
 */
export default function SystemsSection({
  systems: copy,
  pillars,
  landingSystems,
  isAuthenticated,
  signInLabel,
  renderedAt,
}: SystemsSectionProps) {
  const N = landingSystems.length
  const rows = groupSystemRows(pillars.items, landingSystems, pillars.otherHeading)
  const showSignNote = !isAuthenticated && landingSystems.some(canOpen)
  const soonWord = statusWord('coming_soon', copy.status)

  const slugs = rowSlugs(rows)
  const row = (r: SystemsRow<LandingSystem>, i: number) => {
    const slug = slugs[i]
    const pid = `pl-${slug}`
    const meta = rowMeta(r, copy.status)
    const p = r.pillar
    const url = p?.url && /^https:\/\//i.test(p.url) ? p.url : null
    // The line's photo (by pillar icon): a tile under the text, or, for a line without a system
    // category, a banner in the systems column. Inside .rcol/.rbody, so it rises with the row reveal.
    const photo = pillarPhoto(p?.icon)
    // A business line with no photo and nothing to list: its text spans the row (no empty column)
    const solo = r.businessLine && !photo && r.cards.length === 0 && r.soon.length === 0
    return (
      <div key={slug} id={`sys-${slug}`} className={cn('row', solo && 'row-solo')}>
        {/* Rail nodes beside this business line, level with its icon; lit as the rail reaches them */}
        {SIDES.map((x) => (
          <span key={x} aria-hidden="true" className={`rn rs-${x}`}>
            <i />
          </span>
        ))}
        <div className="rcol">
          <div className="rhd">
            {p && <PillarIcon icon={p.icon} />}
            <div className="rtt">
              <h3 className="rt">{r.title}</h3>
              {meta && <p className="rmeta">{meta}</p>}
            </div>
          </div>
          {p?.description && <p className="rdesc">{p.description}</p>}
          {p && url && (
            <a className="lnk rlink" href={url} target="_blank" rel="noopener noreferrer">
              {pillarLinkText(url, p.linkLabel, pillars.visit)}
              <span className="sr"> {copy.newTab}</span>
            </a>
          )}
          {photo && !r.businessLine && <LinePhoto photo={photo} variant="tile" />}
        </div>
        {!solo && (
          <div className="rbody">
            {/* A business line without a system category holds no systems: its photo fills the column */}
            {photo && r.businessLine && <LinePhoto photo={photo} variant="banner" />}
            {r.cards.length > 0 && (
              <ul className="plist">
                {r.cards.map((s) => (
                  <li key={s.id} className="sli">
                    <SystemCard
                      system={s}
                      isAuthenticated={isAuthenticated}
                      copy={copy}
                      renderedAt={renderedAt}
                    />
                  </li>
                ))}
              </ul>
            )}
            {r.soon.length > 0 && (
              <PipelineChips>
                <p id={pid} className="plbl">
                  <span aria-hidden="true" className="pdash" />
                  {pillars.pipelineLabel}
                </p>
                <ul aria-labelledby={pid} className="pul">
                  {r.soon.map((s) => (
                    <PipelineChip key={s.id} system={s} word={soonWord} />
                  ))}
                </ul>
              </PipelineChips>
            )}
            {/* A categorised business line with no systems yet: a card-shaped slot in the card grid */}
            {!r.businessLine && r.total === 0 && N > 0 && (
              <div className="plist">
                <p className="rempty">
                  <span>{pillars.emptyText}</span>
                  <a className="lnk" href={`#${CLOSING_SECTION_ID}`}>
                    {pillars.emptyLink}
                  </a>
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <section id={SYSTEMS_SECTION_ID} className="light sp sys" aria-labelledby={SYSTEMS_HEADING_ID}>
      {/* Gateway rail: two thin rails in the gutters, 40px outside the content edge. ScrollMotion grows
          them with the scroll and lights each row's node; without script or with reduced motion they
          are drawn complete. */}
      {SIDES.map((x) => (
        <Fragment key={x}>
          <span aria-hidden="true" className={`rail rs-${x}`} />
          <span aria-hidden="true" className={`rh rs-${x}`} />
        </Fragment>
      ))}
      <LogoFallback scopeId={SYSTEMS_SECTION_ID} />
      <ScrollMotion />
      <div className="sec swrap">
        <h2 id={SYSTEMS_HEADING_ID} className="sysh">
          {copy.heading}
        </h2>
        <p className="syssub">{copy.subtitle}</p>
        {showSignNote && (
          <p className="sysnote">
            <LockIcon size={16} />
            {copy.signedOutNote}
            <a className="lnk" href={SIGN_IN}>
              {signInLabel}
            </a>
          </p>
        )}
        {/* No systems at all: one section-level empty state instead of an empty note under every line */}
        {N === 0 && (
          <p className="sysempty">
            <span>{copy.empty}</span>
            <a className="lnk" href={`#${CLOSING_SECTION_ID}`}>
              {copy.emptyLink}
            </a>
          </p>
        )}
        <div className="rows">{rows.map(row)}</div>
      </div>
    </section>
  )
}
