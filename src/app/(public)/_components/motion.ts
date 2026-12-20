/**
 * Small shared motion helpers for the landing islands (client islands only import this module).
 * One motion library and one reduced-motion source:
 * - Motion (`motion/react`, LazyMotion + `m`, features loaded async) runs the JS-driven motion: the
 *   hub's entrance-wave and hover lights, and the contact send's light and pulse (ContactSpine).
 * - The one exception is the spine and the Systems once-only row reveal and pulse (spine-motion,
 *   ScrollMotion: IO + WAAPI + CSS),
 *   a PHASE3 must-keep with no Motion equivalent that is lighter (PREMIUM-PLAN §3.1).
 * - Reduced motion everywhere reads Motion's own live state (`reducedMotionNow`, the value
 *   MotionConfig reducedMotion="user" uses), and changes arrive through `onReducedMotionChange`.
 */
import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react'
import {
  hasReducedMotionListener,
  initPrefersReducedMotion,
  prefersReducedMotion as motionReduced,
  useInView,
} from 'motion/react'

/** The comp's ease-out for entrances and draws (CSS/WAAPI string, and Motion's bezier array) */
export const EASE_OUT = 'cubic-bezier(.16,1,.3,1)'
export const EASE_OUT_CURVE = [0.16, 1, 0.3, 1] as const
/** A light's ease along its path (in, then out) */
export const LIGHT_CURVE = [0.45, 0, 0.3, 1] as const

/**
 * The hub's entrance wave has finished by this time (ms after load): HubLights times its wave to
 * it, and later motion that must follow the wave (the Systems online-dot pulse) waits for it.
 */
export const WAVE_END_MS = 4800
/** A send's pulse: one ring out of a core, scale 1 -> scale, opacity -> 0, over ms */
export const SEND_PULSE = { ms: 900, scale: 1.7, opacity: 0.55 } as const

/** Motion's DOM features for the landing's LazyMotion islands, loaded after hydration */
export const loadMotionFeatures = () => import('./motion-features').then((r) => r.default)

/** The media query Motion watches for its reduced-motion state */
const REDUCED_QUERY = '(prefers-reduced-motion)'

/**
 * Reduced motion, now: Motion's live state (`prefersReducedMotion.current`, kept current by the
 * media-query listener Motion installs on first use). No light runs, draws or rises while it is
 * true; everything renders complete. False on the server.
 */
export function reducedMotionNow(): boolean {
  if (typeof window === 'undefined') return false
  if (!hasReducedMotionListener.current) initPrefersReducedMotion()
  return !!motionReduced.current
}

/**
 * Call `onChange(reduced)` when the visitor switches reduced motion on or off mid-session. It
 * listens to the same media query as Motion, created after Motion's (media-query change events
 * fire oldest list first), so `reducedMotionNow()` is already current inside `onChange`.
 * Returns the unsubscribe.
 */
export function onReducedMotionChange(onChange: (reduced: boolean) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  reducedMotionNow() // Motion's listener first
  const mq = window.matchMedia(REDUCED_QUERY)
  const on = () => onChange(!!mq.matches)
  mq.addEventListener?.('change', on)
  return () => mq.removeEventListener?.('change', on)
}

/** The event the contact form dispatches (bubbling, from its root) when its message is sent */
export const CONTACT_SENT_EVENT = 'dx:sent'
/** The landing has one form, in the closing section */
export type ContactSentDetail = { source: 'closing' }

// ── Highlight: a system card the visitor was sent to ───────────────────────

/** The highlight stays ~4s, then its outline fades out for 260ms (.hl, then .hlo) */
export const HL_MS = 3740
export const HL_OUT_MS = 260

let hlEl: HTMLElement | null = null
let hlTimers: ReturnType<typeof setTimeout>[] = []

/** Remove the current highlight (one at a time across the page) */
export function clearHighlight(): void {
  hlTimers.forEach(clearTimeout)
  hlTimers = []
  hlEl?.classList.remove('hl', 'hlo')
  hlEl = null
}

/** Highlight a system card (.hl), then fade it out (.hlo); replaces any earlier highlight */
export function highlight(el: HTMLElement): void {
  clearHighlight()
  hlEl = el
  el.classList.add('hl')
  hlTimers = [
    setTimeout(() => {
      el.classList.add('hlo')
      hlTimers.push(setTimeout(() => el.classList.remove('hl', 'hlo'), HL_OUT_MS))
    }, HL_MS),
  ]
}

// ── Calm: when JS-driven motion must not run ───────────────────────────────

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}
const pageHidden = () => document.hidden
/** The server render (and hydration) treats the page as hidden: no light before the client knows */
const serverHidden = () => true
const subscribeReduced = (onChange: () => void) => onReducedMotionChange(onChange)
const serverReduced = () => false

/**
 * True while JS-driven motion (the hub's lights, the success pulse) must not run:
 * - the visitor prefers reduced motion (`reducedMotionNow`, live: a mid-session switch counts);
 * - the page is in reduced-motion mode (`.rm` on an ancestor);
 * - the root is off screen (less than 20% in view) or not measured yet;
 * - the tab is hidden;
 * - `extra` (the caller's own reason, e.g. stale data).
 * When calm, callers mount no animated element at all, so nothing moves (MotionConfig
 * reducedMotion="user" alone would still run opacity and path animations).
 */
export function useCalm(rootRef: RefObject<Element | null>, extra = false): boolean {
  const reduced = useSyncExternalStore(subscribeReduced, reducedMotionNow, serverReduced)
  const inView = useInView(rootRef, { amount: 0.2 })
  const hidden = useSyncExternalStore(subscribeVisibility, pageHidden, serverHidden)
  const [rm, setRm] = useState(false)
  useEffect(() => {
    const check = setTimeout(() => setRm(!!rootRef.current?.closest('.rm')), 0)
    return () => clearTimeout(check)
  }, [rootRef])
  return reduced || rm || !inView || hidden || extra
}
