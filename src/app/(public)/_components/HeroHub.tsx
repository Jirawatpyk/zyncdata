import type { CSSProperties } from 'react'
import DxtWordmark from '@/components/layouts/DxtWordmark'
import { TooltipProvider } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { fillTemplate, fillTemplateSentences } from '@/lib/content/fill-template'
import LogoFrame from './LogoFrame'
import HubTip, { type HubTipMark } from './HubTip'
import HubNav from './HubNav'
import HubLights from './HubLights'
import { latestCheck } from './check-age'
import { hubLayout, type HubPoint } from './hub-layout'
import { HUB_ID, SYSTEMS_SECTION_ID, systemAnchorId } from './landing-ids'
import { statusWord, type ShownStatus, type StatusCopy } from './system-status'

/** What the hub may know about a system: never its URL, signed in or out */
export interface HubSystem {
  id: string
  name: string
  status: ShownStatus
  description: string
  lastCheckedAt: string | null
  logo: string | null
}

export interface HeroHubProps {
  systems: HubSystem[]
  copy: {
    /** hero.arc.label: the toolbar's name */
    label: string
    /** hero.arc.focusText: '{desc}. Press Enter to show it in the Systems list.' */
    focusText: string
    /** hero.hub.more: '+{n}' */
    more: string
    /** hero.hub.moreAria: '{n} more systems. Show the Systems list.' */
    moreAria: string
    /** systems.status.* words */
    status: StatusCopy
  }
}

/** Status -> class (nodes and beams) and tooltip mark */
const ST: Record<string, { cls: string; mark: HubTipMark }> = {
  online: { cls: 'st-on', mark: 'online' },
  offline: { cls: 'st-off', mark: 'offline' },
  coming_soon: { cls: 'st-soon', mark: 'soon' },
  null: { cls: 'st-unk', mark: 'unknown' },
}
const stOf = (s: ShownStatus) => ST[String(s)] ?? ST.null

const pos = (p: HubPoint | null, x: string, y: string) =>
  p ? { [x]: `${p.x}%`, [y]: `${p.y}%` } : {}

/**
 * The hero hub (PREMIUM-PLAN §1): one DxT core with a beam to each real system. Online beams light
 * once in a short entrance wave, then only when the visitor points at or focuses their node
 * (HubLights); offline systems sit dimmed on a dashed beam; coming-soon systems have no beam. Nodes
 * never move.
 *
 * Server Component: every node, beam and position is in the HTML (hub-layout.ts; CSS picks the
 * ring, tablet fan or phone fan per band), so it is complete with no JS and nothing moves at
 * hydration. Nodes are links to their cards (#sy-<id>) inside one toolbar; HubNav adds roving
 * focus and the scroll-focus-highlight, HubTip the name tooltip. No system URL ever reaches the hub.
 */
export default function HeroHub({ systems, copy }: HeroHubProps) {
  if (systems.length === 0) return null
  const L = hubLayout(systems)
  const latestAt = latestCheck(systems)
  const descId = (id: string) => `hub-${id}-d`
  // hero.arc.focusText per node; a missing description drops only its own sentence
  const descs = new Map(
    L.nodes.map((n) => [
      n.system.id,
      fillTemplateSentences(copy.focusText, { desc: n.system.description }),
    ]),
  )

  const beams = (band: 'ring' | 'tablet' | 'phone') =>
    L.nodes.map((n) => {
      const d = n.beam[band]
      // coming soon: no beam; phone: only the nodes shown there
      if (!d || n.system.status === 'coming_soon') return null
      const st = stOf(n.system.status)
      return (
        <path
          key={n.system.id}
          d={d}
          data-beam={n.system.id}
          // offline beams are dashed and do not draw in, so they keep plain lengths
          pathLength={n.system.status === 'offline' ? undefined : 1}
          className={cn('hb', st.cls)}
          style={{ '--i': n.index } as CSSProperties}
        />
      )
    })

  return (
    <div id={HUB_ID} className="hub" data-k={L.slotsWide}>
      <div className="hub-box">
        <span aria-hidden="true" className="hub-halo" />
        <svg
          aria-hidden="true"
          focusable="false"
          className="hub-svg hub-svg-r"
          viewBox="0 0 400 400"
          preserveAspectRatio="xMidYMid meet"
        >
          {beams('ring')}
        </svg>
        <svg
          aria-hidden="true"
          focusable="false"
          className="hub-svg hub-svg-t"
          viewBox="0 0 500 300"
          preserveAspectRatio="xMidYMid meet"
        >
          {beams('tablet')}
        </svg>
        <svg
          aria-hidden="true"
          focusable="false"
          className="hub-svg hub-svg-m"
          viewBox="0 0 500 300"
          preserveAspectRatio="xMidYMid meet"
        >
          {beams('phone')}
        </svg>
        {/* The beam lights and the hero-form pulse (Motion); nothing renders while calm */}
        <HubLights latestAt={latestAt} />
        <div aria-hidden="true" className="hub-core">
          <DxtWordmark />
        </div>
        <TooltipProvider delayDuration={120} skipDelayDuration={400}>
          <div role="toolbar" aria-label={copy.label} className="hub-nodes">
            {L.nodes.map((n) => {
              const s = n.system
              const st = stOf(s.status)
              const word = statusWord(s.status, copy.status)
              const style = {
                ...pos(n.ring, '--rx', '--ry'),
                ...pos(n.tablet, '--tx', '--ty'),
                ...pos(n.phone, '--mx', '--my'),
                '--i': n.index,
              } as CSSProperties
              return (
                <HubTip
                  key={s.id}
                  name={s.name}
                  word={word}
                  mark={st.mark}
                  ringSide={n.ring.y > 50 ? 'bottom' : 'top'}
                  link={{
                    href: `#${systemAnchorId(s.id)}`,
                    'data-sys': s.id,
                    className: cn('hub-n', st.cls, n.hideOnPhone && 'hub-xm'),
                    style,
                    'aria-label': `${s.name}, ${word}`,
                    'aria-describedby': descs.get(s.id) ? descId(s.id) : undefined,
                  }}
                >
                  <LogoFrame name={s.name} logo={s.logo} surface="dark" />
                </HubTip>
              )
            })}
            {L.moreWide && (
              <a
                href={`#${SYSTEMS_SECTION_ID}`}
                className="hub-n hub-more hub-mw"
                style={
                  {
                    ...pos(L.moreWide.ring, '--rx', '--ry'),
                    ...pos(L.moreWide.tablet, '--tx', '--ty'),
                    '--i': L.slotsWide - 1,
                  } as CSSProperties
                }
                aria-label={fillTemplate(copy.moreAria, { n: L.moreWide.count })}
              >
                <span aria-hidden="true">{fillTemplate(copy.more, { n: L.moreWide.count })}</span>
              </a>
            )}
            {L.morePhone && (
              <a
                href={`#${SYSTEMS_SECTION_ID}`}
                className="hub-n hub-more hub-mp"
                style={
                  {
                    ...pos(L.morePhone.phone, '--mx', '--my'),
                    '--i': L.slotsPhone - 1,
                  } as CSSProperties
                }
                aria-label={fillTemplate(copy.moreAria, { n: L.morePhone.count })}
              >
                <span aria-hidden="true">{fillTemplate(copy.more, { n: L.morePhone.count })}</span>
              </a>
            )}
          </div>
        </TooltipProvider>
        {/* Each node's description for screen readers (hero.arc.focusText) */}
        {L.nodes.map((n) =>
          descs.get(n.system.id) ? (
            <span key={n.system.id} id={descId(n.system.id)} hidden>
              {descs.get(n.system.id)}
            </span>
          ) : null,
        )}
        <HubNav hubId={HUB_ID} />
      </div>
    </div>
  )
}
