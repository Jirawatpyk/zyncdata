'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LazyMotion, MotionConfig } from 'motion/react'
import * as m from 'motion/react-m'
import { CLOSING_SECTION_ID } from './landing-ids'
import {
  CONTACT_SENT_EVENT,
  EASE_OUT_CURVE,
  LIGHT_CURVE,
  SEND_PULSE,
  loadMotionFeatures,
  useCalm,
  type ContactSentDetail,
} from './motion'
import { attachSpine } from './spine-motion'

/** The send's light: one dash down the spine's last segment into the DxT node */
export const SEND_LIGHT_MS = 700
/** The light's length (px) */
export const SEND_LIGHT_PX = 40
/** The node's pulse starts as the light reaches its rim */
export const SEND_PULSE_AT_MS = 560
/** Unmount deadlines: Motion's features load async, so completion never waits on Motion */
const DONE_PAD_MS = 100

type Light = { key: number; to: number }

/**
 * The spine's last segment and its DxT end node, in the Contact section (SHOWCASE-PLAN §5.3-5.4 and
 * "Revise 2"): the hub's signal ends here, on the dark closing band beside the page's only form.
 * - Renders the end node (`.spn-end`, decorative; the wordmark comes in as `children`), complete
 *   and lit on the server, so no JS, reduced motion and `.rm` show the finished state.
 * - Attaches the spine (`attachSpine`) to `#contact`: the line grows with the scroll from the
 *   section's top edge (where the Systems segment ends) to the node's centre, its head taking over
 *   from the Systems head at the seam; the node lights once as the head reaches it.
 * - When the form is sent (`dx:sent`, source 'closing'): one 40px light runs the segment into the
 *   node (700ms), and as it arrives the node gives one ring pulse (SEND_PULSE, 900ms). Below 768px
 *   there is no segment (landing.css hides the line and the light): the pulse alone answers. Both are
 *   unmounted by timers within 1.6s and never replay without a new send. Calm (reduced motion,
 *   `.rm`, the node off screen, a hidden tab): nothing mounts; the form still focuses its sent card.
 * Receives no data: everything it reads is the section's own DOM.
 */
export default function ContactSpine({ children }: { children: ReactNode }) {
  const nodeRef = useRef<HTMLDivElement>(null)
  const calm = useCalm(nodeRef)
  const calmRef = useRef(calm)
  useEffect(() => {
    calmRef.current = calm
  })
  const [light, setLight] = useState<Light | null>(null)
  const [pulse, setPulse] = useState<number | null>(null)
  const keys = useRef(0)

  // The spine: line, head and the node's one-shot light
  useEffect(() => {
    const node = nodeRef.current
    const section = node?.closest<HTMLElement>(`#${CLOSING_SECTION_ID}`)
    if (!node || !section) return
    return attachSpine(section, {
      start: () => 0,
      end: () => node.offsetTop + node.offsetHeight / 2,
      headIn: true,
    })
  }, [])

  // The send: one light into the node, then one pulse out of it
  useEffect(() => {
    const node = nodeRef.current
    const section = node?.closest<HTMLElement>(`#${CLOSING_SECTION_ID}`)
    if (!node || !section) return
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const later = (fn: () => void, ms: number) => {
      const t = setTimeout(() => {
        timers.delete(t)
        fn()
      }, ms)
      timers.add(t)
    }
    const onSent = (event: Event) => {
      const detail = (event as CustomEvent<ContactSentDetail>).detail
      if (detail?.source !== 'closing' || calmRef.current) return
      // the signal has arrived: the node is lit whatever the scroll did
      node.classList.remove('off')
      timers.forEach(clearTimeout)
      timers.clear()
      const key = ++keys.current
      // from above the section's top edge to the node's rim (px down the segment)
      setLight({ key, to: Math.max(0, node.offsetTop - SEND_LIGHT_PX) })
      setPulse(null)
      later(() => setLight((l) => (l?.key === key ? null : l)), SEND_LIGHT_MS + DONE_PAD_MS)
      later(() => setPulse(key), SEND_PULSE_AT_MS)
      later(() => setPulse((p) => (p === key ? null : p)), SEND_PULSE_AT_MS + SEND_PULSE.ms + DONE_PAD_MS)
    }
    section.addEventListener(CONTACT_SENT_EVENT, onSent)
    return () => {
      section.removeEventListener(CONTACT_SENT_EVENT, onSent)
      timers.forEach(clearTimeout)
    }
  }, [])

  // Calm mid-send (the visitor switches reduced motion on, the tab hides): drop what is running
  const running = !calm
  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user">
        {running && light && (
          <m.span
            key={light.key}
            aria-hidden="true"
            className="spn-light"
            initial={{ y: -SEND_LIGHT_PX, opacity: 0 }}
            animate={{ y: light.to, opacity: [0, 1, 1, 0] }}
            transition={{
              y: { duration: SEND_LIGHT_MS / 1000, ease: LIGHT_CURVE },
              opacity: { duration: SEND_LIGHT_MS / 1000, times: [0, 0.15, 0.85, 1], ease: 'linear' },
            }}
          />
        )}
        <div ref={nodeRef} aria-hidden="true" className="spn-end">
          <i />
          {children}
          {running && pulse !== null && (
            <m.span
              key={pulse}
              className="spn-pulse"
              initial={{ scale: 1, opacity: SEND_PULSE.opacity }}
              animate={{ scale: SEND_PULSE.scale, opacity: 0 }}
              transition={{ duration: SEND_PULSE.ms / 1000, ease: EASE_OUT_CURVE }}
            />
          )}
        </div>
      </MotionConfig>
    </LazyMotion>
  )
}
