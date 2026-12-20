'use client'

import { useEffect, useRef, useState } from 'react'
import { LazyMotion, MotionConfig } from 'motion/react'
import * as m from 'motion/react-m'
import { isStale } from './check-age'
import {
  CONTACT_SENT_EVENT,
  EASE_OUT_CURVE,
  LIGHT_CURVE,
  loadMotionFeatures,
  useCalm,
  type ContactSentDetail,
} from './motion'
import { HERO_SECTION_ID } from './landing-ids'
import { FAN_VIEW_W, RING_VIEW, trimBeam } from './hub-layout'
import { useMinWidth } from './use-min-width'

export interface HubLightsProps {
  /** The newest check time (ISO): the visitor's clock decides when it is stale */
  latestAt: string | null
}

/** The entrance wave: the first light once the CSS entrance has settled (ms after load) */
export const WAVE_START_MS = 1600
/** ...and every light of the wave has finished by this time (ms after load) */
export const WAVE_END_MS = 4800
/** One light (a short dash travelling node -> core), and the most time between two wave lights */
export const LIGHT_MS = 1600
const STAGGER_MAX_MS = 250
/** A light's (or the pulse's) unmount deadline: features load async, so never wait on Motion */
const UNMOUNT_PAD_MS = 100
const PULSE_MS = 900
/** The entrance has long finished: mark the hub so a band change never replays it */
export const HUB_IN_MS = 1500


type Band = 'r' | 't' | 'm'
type Beam = { id: string; d: string }
type Light = Beam & { key: number }

/**
 * When the entrance wave runs, from the time the island mounted (`sinceLoad`, ms after load) and
 * the number of online beams: its delay from mount and the gap between two lights. Null: no wave
 * (no online beam, or mounted too late for the last light to end by WAVE_END_MS).
 */
export function wavePlan(beams: number, sinceLoad: number): { delay: number; stagger: number } | null {
  if (beams < 1) return null
  const start = Math.max(WAVE_START_MS, sinceLoad)
  const room = WAVE_END_MS - LIGHT_MS - start
  if (room < 0) return null
  return {
    delay: start - sinceLoad,
    stagger: beams > 1 ? Math.min(STAGGER_MAX_MS, room / (beams - 1)) : 0,
  }
}

/** ms since the page loaded (navigation start) */
const sinceLoad = () => (typeof performance !== 'undefined' ? performance.now() : 0)
/**
 * Set once a hub has been mounted for HUB_IN_MS (not at mount: a dev StrictMode remount is the same
 * load). A later mount is a client-side return to the page, which replays the CSS entrance: its
 * wave is timed from that mount instead of the document load.
 */
let pageLoadSeen = false

/**
 * The hub's JS-driven motion (Motion, LazyMotion + m, features loaded async). Bounded, never a loop:
 * - The entrance wave, once per mount: each online beam of the band shown lights once, node ->
 *   core, a short dash running the beam from the node plate's edge to the core's rim in 1.6s
 *   (so it is seen for its whole life), staggered (at most 250ms apart) so the last one has
 *   finished 4.8s after load. A hub that mounts too late for that gets no wave. A later mount
 *   (a client-side return to the page) times its wave from that mount.
 * - After that, a beam lights only when the visitor points at or focuses its online node (once
 *   per hover or focus; never for offline, unknown or coming-soon nodes).
 * - When the hero form is sent (`dx:sent`, source 'hero'), one ring pulses out of the core.
 * - Calm (useCalm): reduced motion, `.rm`, the hub off screen, a hidden tab or stale data mount
 *   no light and no pulse at all; calm during the wave drops the rest of it. Stale data also
 *   sets `data-stale` on the hub, so online beams draw like status unknown.
 * - 1.5s after mount it sets `data-in` on the hub (never removed), which turns the CSS entrance
 *   off, so a band change (display none -> block) does not replay it.
 * Reads the beams' `d` from the server-rendered SVG (`path.st-on[data-beam]`): no system data in
 * its props.
 */
export default function HubLights({ latestAt }: HubLightsProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const ring = useMinWidth(1024)
  const tablet = useMinWidth(768)
  const band: Band = ring ? 'r' : tablet ? 't' : 'm'
  const bandRef = useRef(band)

  const [stale, setStale] = useState(false)
  const [lights, setLights] = useState<Light[]>([])
  const [pulse, setPulse] = useState(0)
  const lightsRef = useRef(lights)
  const nextKey = useRef(0)

  const calm = useCalm(rootRef, stale)
  const calmRef = useRef(calm)
  useEffect(() => {
    calmRef.current = calm
    bandRef.current = band
    lightsRef.current = lights
  })

  // Stale: decided on the visitor's clock, rechecked every minute (schedules no motion)
  useEffect(() => {
    const hub = rootRef.current?.closest('.hub')
    const tick = () => {
      const s = isStale(latestAt, Date.now())
      setStale(s)
      hub?.toggleAttribute('data-stale', s)
    }
    const first = setTimeout(tick, 0)
    const timer = setInterval(tick, 60_000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
      hub?.removeAttribute('data-stale')
    }
  }, [latestAt])

  // The entrance is done: data-in stays for the life of the page (removing it would replay it)
  useEffect(() => {
    const hub = rootRef.current?.closest('.hub')
    const t = setTimeout(() => {
      hub?.setAttribute('data-in', '')
      pageLoadSeen = true
    }, HUB_IN_MS)
    return () => clearTimeout(t)
  }, [])

  // Lights: the wave, then one per hover or focus of an online node
  useEffect(() => {
    const hub = rootRef.current?.closest('.hub')
    if (!hub) return
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const later = (fn: () => void, ms: number) => {
      const t = setTimeout(() => {
        timers.delete(t)
        fn()
      }, ms)
      timers.add(t)
    }
    /**
     * The light's path: the beam trimmed from its node plate's edge to the core's rim, so the light
     * is seen for its whole run. Measured now (fan boxes are fluid, node and core sizes are fixed
     * px per band); offsetWidth ignores the entrance scale and the hover lift. Unmeasurable (no
     * layout): the beam itself.
     */
    const lightD = (id: string, d: string) => {
      const w = hub.querySelector<HTMLElement>('.hub-box')?.clientWidth ?? 0
      const core = hub.querySelector<HTMLElement>('.hub-core')?.offsetWidth ?? 0
      const node =
        Array.from(hub.querySelectorAll<HTMLElement>('.hub-n[data-sys]')).find((n) => n.dataset.sys === id)
          ?.offsetWidth ?? 0
      if (!w || !core || !node) return d
      const u = (bandRef.current === 'r' ? RING_VIEW : FAN_VIEW_W) / w
      return trimBeam(d, (node / 2) * u, (core / 2) * u)
    }
    /** The online beams of the band shown now, in node order (stale data is calm: none light) */
    const onlineBeams = (): Beam[] =>
      Array.from(
        hub.querySelectorAll<SVGPathElement>(`.hub-svg-${bandRef.current}:not(.hub-fx-svg) path.st-on[data-beam]`),
      ).map((p) => {
        const id = p.getAttribute('data-beam') ?? ''
        return { id, d: lightD(id, p.getAttribute('d') ?? '') }
      })
    const light = (b: Beam) => {
      if (calmRef.current || lightsRef.current.some((l) => l.id === b.id)) return
      const key = ++nextKey.current
      lightsRef.current = [...lightsRef.current, { ...b, key }]
      setLights(lightsRef.current)
      later(() => {
        lightsRef.current = lightsRef.current.filter((l) => l.key !== key)
        setLights((ls) => ls.filter((l) => l.key !== key))
      }, LIGHT_MS + UNMOUNT_PAD_MS)
    }

    // The wave: planned at mount from the document load (or, on a later mount, from the mount
    // itself), run once; calm when it is due (or mid-wave) drops it
    const t0 = pageLoadSeen ? 0 : sinceLoad()
    const first = wavePlan(1, t0)
    if (first) {
      later(() => {
        const beams = onlineBeams()
        const plan = wavePlan(beams.length, t0)
        if (!plan || calmRef.current) return
        let dropped = false
        beams.forEach((b, i) => {
          const run = () => {
            dropped ||= calmRef.current
            if (!dropped) light(b)
          }
          if (i === 0) run()
          else later(run, i * plan.stagger)
        })
      }, first.delay)
    }

    // Hover or focus: the node's beam lights once (an online node in this band only)
    let hotId: string | null = null
    const nodeId = (t: EventTarget | null) =>
      t instanceof Element ? (t.closest<HTMLElement>('.hub-n[data-sys]')?.dataset.sys ?? null) : null
    const over = (e: Event) => {
      const id = nodeId(e.target)
      if (id === hotId) return
      hotId = id
      const b = id ? onlineBeams().find((x) => x.id === id) : undefined
      if (b) light(b)
    }
    const out = (e: Event) => {
      if (!nodeId((e as PointerEvent | FocusEvent).relatedTarget)) hotId = null
    }
    const evs: [string, EventListener][] = [
      ['pointerover', over],
      ['pointerout', out],
      ['focusin', over],
      ['focusout', out],
    ]
    evs.forEach(([n, f]) => hub.addEventListener(n, f))
    return () => {
      evs.forEach(([n, f]) => hub.removeEventListener(n, f))
      timers.forEach(clearTimeout)
    }
  }, [])

  // The hero form was sent: one pulse out of the core (not while calm)
  useEffect(() => {
    const top = document.getElementById(HERO_SECTION_ID)
    if (!top) return
    let off: ReturnType<typeof setTimeout> | undefined
    const onSent = (e: Event) => {
      if ((e as CustomEvent<ContactSentDetail>).detail?.source !== 'hero' || calmRef.current) return
      setPulse((p) => p + 1)
      clearTimeout(off)
      off = setTimeout(() => setPulse(0), PULSE_MS + UNMOUNT_PAD_MS)
    }
    top.addEventListener(CONTACT_SENT_EVENT, onSent)
    return () => {
      top.removeEventListener(CONTACT_SENT_EVENT, onSent)
      clearTimeout(off)
    }
  }, [])

  const drop = (key: number) => setLights((ls) => ls.filter((l) => l.key !== key))

  return (
    <div ref={rootRef} aria-hidden="true" className="hub-fx">
      <LazyMotion features={loadMotionFeatures} strict>
        <MotionConfig reducedMotion="user">
          <svg
            focusable="false"
            className={`hub-svg hub-fx-svg hub-svg-${band}`}
            viewBox={band === 'r' ? '0 0 400 400' : '0 0 500 300'}
            preserveAspectRatio="xMidYMid meet"
          >
            {!calm &&
              lights.map((l) => (
                <m.path
                  key={l.key}
                  className="hub-light"
                  data-beam={l.id}
                  d={l.d}
                  initial={{ pathLength: 0.16, pathOffset: 0, opacity: 0 }}
                  animate={{ pathOffset: [0, 0.84], opacity: [0, 1, 1, 0] }}
                  transition={{
                    pathOffset: { duration: LIGHT_MS / 1000, ease: LIGHT_CURVE },
                    opacity: { duration: LIGHT_MS / 1000, times: [0, 0.15, 0.8, 1], ease: 'linear' },
                  }}
                  onAnimationComplete={() => drop(l.key)}
                />
              ))}
          </svg>
          {pulse > 0 && !calm && (
            <m.span
              key={pulse}
              className="hub-pulse"
              initial={{ scale: 1, opacity: 0.55 }}
              animate={{ scale: 1.7, opacity: 0 }}
              transition={{ duration: PULSE_MS / 1000, ease: EASE_OUT_CURVE }}
              onAnimationComplete={() => setPulse(0)}
            />
          )}
        </MotionConfig>
      </LazyMotion>
    </div>
  )
}
