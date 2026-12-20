'use client'

import { useEffect } from 'react'
import { SYSTEMS_SECTION_ID } from './landing-ids'
import { isStale } from './check-age'
import { EASE_OUT, WAVE_END_MS, onReducedMotionChange, reducedMotionNow } from './motion'
import { attachSpine } from './spine-motion'

/** A row armed for its reveal: its parts wait hidden (landing.css `.rv0 > *`) */
const ARMED = 'rv0'
/** IntersectionObserver never reported: show everything */
const IO_FALLBACK_MS = 1500

/** The row reveal (SHOWCASE-PLAN §3.7): rise, duration, the step between items and their last start */
export const REVEAL = { y: 12, ms: 400, step: 60, startCap: 300 } as const
/** Where the compact cards and chips start after the heading (the featured card starts at one step) */
const LIST_START = 2 * REVEAL.step

/** The online pulse: a card must be this visible, and cards in one row pulse this far apart (cap) */
export const PULSE = { visible: 0.6, step: 60, cap: 300 } as const
/** A card that has pulsed (landing.css runs `dx-pz` on its dot once) */
const PULSED = 'pz'

/** Rise (or only fade, y = 0) an element in once (WAAPI; the first frame holds through the delay) */
function rise(el: Element | null | undefined, y: number, delay: number) {
  if (!el || typeof (el as HTMLElement).animate !== 'function') return
  ;(el as HTMLElement).animate(
    [{ opacity: 0, transform: y ? `translateY(${y}px)` : 'none' }, { opacity: 1, transform: 'none' }],
    { duration: REVEAL.ms, delay, easing: EASE_OUT, fill: 'backwards' },
  )
}

/** A row's live online cards (never offline, unknown or coming soon: chips have no dot) */
const onlineCards = (row: Element) =>
  Array.from(row.querySelectorAll<HTMLElement>('a.lv')).filter((a) => {
    const dot = a.querySelector('.pdot')
    return !!dot && !dot.classList.contains('d-off') && !dot.classList.contains('d-unk')
  })

/**
 * Scroll motion for the Systems section. Renders nothing and receives no data: the spine, its
 * nodes and the rows are server-rendered in their finished state (no JS, reduced motion: complete
 * and static). Once mounted it
 * - attaches the spine (`attachSpine`): the line grows with the scroll and each business line's
 *   node lights once as the head reaches it;
 * - arms (hides) the rows that start below the fold and reveals each once as it enters view (its
 *   top 10% above the viewport's bottom edge): the heading band and the stage photo, then the
 *   featured card one step later, then the compact cards and the pipeline chips, each 400ms with a
 *   12px rise, at most 60ms apart, every start within 300ms (all done by 700ms at any count).
 *   Never replays; focus entering an armed row (keyboard, or a hub node sending focus to its card)
 *   reveals it at once; if IntersectionObserver never reports, everything shows after 1.5s;
 * - gives each live online card one soft pulse of its status dot: a line's node lighting arms its
 *   online cards, and each pulses once when it is at least 60% in view and its own reveal has
 *   landed (the featured card at 460ms, each compact card at its own start + 400ms; 60ms apart in
 *   a row, 300ms cap; a card of a row still waiting for its reveal pulses after the reveal). Lines already lit at mount arm when the hero's wave has ended (WAVE_END_MS after load).
 *   No pulse with stale data (`data-latest` over 12 hours old), reduced motion or `.rm`.
 */
export default function ScrollMotion() {
  useEffect(() => {
    const s = document.getElementById(SYSTEMS_SECTION_ID)
    if (!s) return
    const all = (q: string, e: ParentNode = s) => Array.from(e.querySelectorAll<HTMLElement>(q))
    const reduced = () => reducedMotionNow() || !!s.closest('.rm')
    const hasIO = typeof IntersectionObserver !== 'undefined'
    const spineLine = s.querySelector<HTMLElement>(':scope > .spn')

    // ── Rows: armed once, revealed once ──────────────────────────────────
    const pend = new Set<Element>()
    /** When each risen element (a card or its wrapper) lands, page time: its card pulses after it */
    const landsAt = new Map<Element, number>()
    /** Online cards seen while their row still waited for its reveal: they pulse once it lands */
    const waiting = new Map<Element, HTMLElement[]>()
    let rowIO: IntersectionObserver | null = null
    const show = (row: Element, now: boolean) => {
      if (!pend.delete(row)) return
      rowIO?.unobserve(row)
      row.classList.remove(ARMED)
      if (!now) {
        const t0 = performance.now()
        const go = (el: Element | null | undefined, y: number, delay: number) => {
          if (!el) return
          landsAt.set(el, t0 + delay + REVEAL.ms)
          rise(el, y, delay)
        }
        go(row.querySelector(':scope > .rhead'), REVEAL.y, 0)
        go(row.querySelector(':scope > .rstage > .lph'), 0, 0)
        go(row.querySelector(':scope > .rstage > .sfw'), REVEAL.y, REVEAL.step)
        const items = [
          ...all(':scope > .plist > *', row),
          ...all(':scope > .pipe > .plbl, :scope > .pipe > .pul > li', row),
        ]
        const st = Math.min(REVEAL.step, (REVEAL.startCap - LIST_START) / Math.max(1, items.length - 1))
        items.forEach((el, i) => go(el, REVEAL.y, LIST_START + i * st))
      }
      const seen = waiting.get(row)
      if (seen) {
        waiting.delete(row)
        pulseCards(seen, row)
      }
    }
    const showAll = () => Array.from(pend).forEach((r) => show(r, true))
    const onFocus = (e: FocusEvent) => {
      const row = (e.target as Element | null)?.closest?.('.row')
      if (row) show(row, false)
    }

    // ── Online pulse: armed by the line's node, fired by the card's own visibility ──
    const latest = s.dataset.latest
    const pulseOff = () => reduced() || isStale(latest, Date.now())
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const later = (fn: () => void, ms: number) => {
      const t = setTimeout(() => {
        timers.delete(t)
        fn()
      }, ms)
      timers.add(t)
    }
    const armedRows = new Set<Element>()
    let cardIO: IntersectionObserver | null = null
    /** Per row: when its first pulse was scheduled and its latest one (page time, ms) */
    const slots = new Map<Element, { first: number; last: number }>()
    /** When a card has landed: its own reveal's end (the card or its wrapper), now if it never rose */
    const landedAt = (c: HTMLElement, row: Element) => {
      for (let el: Element | null = c; el && el !== row; el = el.parentElement) {
        const t = landsAt.get(el)
        if (t !== undefined) return t
      }
      return -Infinity
    }
    function pulseCards(cards: HTMLElement[], row: Element) {
      // a row still waiting for its reveal: its cards are not on screen yet, they pulse after it
      if (pend.has(row)) {
        waiting.set(row, [...(waiting.get(row) ?? []), ...cards])
        return
      }
      const now = performance.now()
      for (const c of cards) {
        // each card pulses as its own reveal lands (the featured card first); cards of one row stay
        // one step apart, whichever report they arrive in, within the cap
        const landed = Math.max(now, landedAt(c, row))
        const slot = slots.get(row)
        const at = slot ? Math.min(Math.max(landed, slot.last + PULSE.step), slot.first + PULSE.cap) : landed
        slots.set(row, { first: slot?.first ?? at, last: at })
        const go = () => {
          if (!pulseOff()) c.classList.add(PULSED)
        }
        if (at > now) later(go, at - now)
        else go()
      }
    }
    const armRow = (row: Element | null) => {
      if (!row || armedRows.has(row) || pulseOff() || !hasIO) return
      armedRows.add(row)
      const cards = onlineCards(row).filter((c) => !c.classList.contains(PULSED))
      if (!cards.length) return
      cardIO ??= new IntersectionObserver(
        (es) => {
          const seen = new Map<Element, HTMLElement[]>()
          for (const e of es) {
            if (!e.isIntersecting || e.intersectionRatio < PULSE.visible) continue
            const c = e.target as HTMLElement
            cardIO?.unobserve(c)
            const r = c.closest('.row')!
            seen.set(r, [...(seen.get(r) ?? []), c])
          }
          seen.forEach(pulseCards)
        },
        { threshold: PULSE.visible },
      )
      cards.forEach((c) => cardIO!.observe(c))
    }

    const detachSpine = attachSpine(s, {
      start: () => spineLine?.offsetTop ?? 0,
      end: () => s.getBoundingClientRect().height,
      onLit: (node) => armRow(node.closest('.row')),
      atMount: (lit) => {
        const rows = lit.map((n) => n.closest('.row')).filter(Boolean)
        if (!rows.length || pulseOff()) return
        later(() => rows.forEach(armRow), Math.max(0, WAVE_END_MS - performance.now()))
      },
    })

    // Arm only the rows wholly below the fold (only with motion and IntersectionObserver). A row
    // already on screen at mount is never hidden after being painted, even one in the bottom 10%
    // that the IO's -10% margin would not reveal until the next scroll; that margin only sets
    // when an armed row is revealed.
    let fallback: ReturnType<typeof setTimeout> | undefined
    if (!reduced() && hasIO) {
      let reported = false
      const vh = window.innerHeight
      rowIO = new IntersectionObserver(
        (es) => {
          reported = true
          for (const e of es) if (e.isIntersecting) show(e.target, false)
        },
        { rootMargin: '0px 0px -10% 0px' },
      )
      for (const row of all('.row')) {
        if (row.getBoundingClientRect().top >= vh) {
          row.classList.add(ARMED)
          pend.add(row)
          rowIO.observe(row)
        }
      }
      fallback = setTimeout(() => {
        if (!reported) showAll()
      }, IO_FALLBACK_MS)
    }

    s.addEventListener('focusin', onFocus)
    // Reduced motion switched on mid-session: show every waiting row, drop every waiting pulse
    const offReduced = onReducedMotionChange((rm) => {
      if (!rm) return
      waiting.clear()
      showAll()
      timers.forEach(clearTimeout)
      timers.clear()
      cardIO?.disconnect()
    })
    return () => {
      clearTimeout(fallback)
      timers.forEach(clearTimeout)
      rowIO?.disconnect()
      cardIO?.disconnect()
      s.removeEventListener('focusin', onFocus)
      offReduced()
      detachSpine()
      // Back to the finished, static look (a remount arms afresh)
      waiting.clear()
      showAll()
    }
  }, [])
  return null
}
