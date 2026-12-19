'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { fillTemplateSentences } from '@/lib/content/fill-template'
import { arcLayout, firstStop, labelLayout, nodeFace, rovingTarget, timeAt, type ArcFrame, type ArcLayout } from './arc-geometry'
import { CONTACT_SENT_EVENT, isPhoneLayout, prefersReducedMotion, runLight, type ContactSentDetail } from './motion'
import { HERO_SECTION_ID, HERO_TITLE_ID, SYSTEMS_SECTION_ID, systemAnchorId } from './landing-ids'
import { statusAria, statusText, statusWord, type ShownStatus, type StatusCopy } from './system-status'

/** What the arc may know about a system: never its URL or logo */
export interface ArcSystem {
  id: string
  name: string
  status: ShownStatus
  description: string
  lastCheckedAt: string | null
}

export interface HeroArcProps {
  systems: ArcSystem[]
  copy: {
    /** hero.arc.label: the toolbar's name */
    label: string
    /** hero.arc.focusText: '{desc}. Press Enter to show it in the Systems list.' */
    focusText: string
    /** systems.status.* words */
    status: StatusCopy
  }
  /** The server's clock (ms): check times in node names match the server render, then refresh */
  renderedAt: number
  /** The hero content (H1, description, legend, form or panel): server-rendered */
  children: ReactNode
}

type Band = 'm' | 't' | 'w' | 'd'

/**
 * The arc and the node positions come from CSS (landing.css `.arcl`, container units), so they are
 * right at any width from the first paint, with or without JS. Before the island has measured the
 * hero (server render, no JS), each CSS band (phone, 768-1023, 1024-1279, 1280+) also shows node
 * sizes and labels worked out for a typical width of that band. Once measured, the active band's
 * layer stays mounted and refines them in place (no restarted draw, nothing moves).
 */
const FALLBACK_FRAMES: Record<Band, ArcFrame> = {
  m: { width: 390, height: 850, viewportWidth: 390, viewportHeight: 844 },
  t: { width: 820, height: 880, viewportWidth: 820, viewportHeight: 1180 },
  w: { width: 1152, height: 800, viewportWidth: 1152, viewportHeight: 900 },
  d: { width: 1440, height: 765, viewportWidth: 1440, viewportHeight: 900 },
}
const BANDS: Band[] = ['m', 't', 'w', 'd']

const bandOf = (f: ArcFrame): Band =>
  isPhoneLayout(f.viewportWidth, f.viewportHeight)
    ? 'm'
    : f.viewportWidth >= 1280
      ? 'd'
      : f.viewportWidth >= 1024
        ? 'w'
        : 't'

/** Highlight on the system after the flight lands (~4s, then the outline fades for 250ms) */
const HL_MS = 3740
const HL_OUT_MS = 260
/** The sweep's period and the first sweep after load (the nodes settle by ~1.9s) */
const SWEEP_EVERY = 7000
const FIRST_SWEEP = 2300
const SWEEP_EASE = 'cubic-bezier(.2,.7,.3,1)'

interface Run {
  a: Animation
  pings: Animation[]
  big: boolean
}

/**
 * The hero section (#top) and its AI arc: a gateway that monitors DxT's systems.
 *
 * - The arc and node centres are CSS (landing.css `.arcl`, container units), so nothing moves at
 *   hydration; node sizes, labels and the sweep use the measured geometry (ResizeObserver, renderVals).
 * - Nodes are one toolbar (roving tabindex; arrows, Home, End). Labels show on mouse hover,
 *   keyboard focus, or a first touch tap (a second tap activates); Escape or a tap elsewhere closes.
 * - Activating a node flies a light to its card (#sy-<id>; #systems while that list is missing),
 *   scrolls there, moves focus and highlights it. Reduced motion: an instant jump, highlight kept.
 * - Load: the arc draws while each node settles as the line reaches it (CSS). Then a monitoring
 *   sweep every 7s while the hero is on screen and the tab visible, held while a node is
 *   hovered/focused or the hero form has focus. The halftone drifts with a mouse pointer. When the
 *   hero form is sent (`dx:sent`, source 'hero') a longer light runs the arc.
 * - Reduced motion: everything static and complete.
 */
export default function HeroArc({ systems, copy, renderedAt, children }: HeroArcProps) {
  const sectionRef = useRef<HTMLElement>(null)
  const heroRef = useRef<HTMLDivElement>(null)
  const dotRef = useRef<HTMLDivElement>(null)
  const sweepRef = useRef<SVGGElement>(null)
  const flyRef = useRef<HTMLSpanElement>(null)
  const nodeRefs = useRef<(HTMLButtonElement | null)[]>([])

  const [frame, setFrame] = useState<ArcFrame | null>(null)
  const [now, setNow] = useState(renderedAt)
  /** Node under the mouse (label only), with keyboard focus (label + announcement), pinned by a touch tap */
  const [hov, setHov] = useState<number | null>(null)
  const [foc, setFoc] = useState<number | null>(null)
  const [pin, setPin] = useState<number | null>(null)
  const statuses = useMemo(() => systems.map((s) => s.status), [systems])
  const [ai, setAi] = useState(() => firstStop(statuses))
  const N = systems.length

  const leaveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const lastPointer = useRef('')
  /** The committed label state, for the document listeners and the touch handler */
  const state = useRef({ hov, foc, pin })
  useLayoutEffect(() => {
    state.current = { hov, foc, pin }
  })

  // ── Measure the hero (width, height) and the window bands ───────────────
  useLayoutEffect(() => {
    const hero = heroRef.current
    if (!hero) return
    let raf = 0
    const measure = () => {
      const next: ArcFrame = {
        width: hero.offsetWidth || window.innerWidth,
        height: hero.offsetHeight,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      }
      // a new width or height, or a new window width (the bands), re-lays the arc out
      setFrame((prev) =>
        prev &&
        Math.abs(prev.width - next.width) <= 1 &&
        Math.abs(prev.height - next.height) <= 1 &&
        prev.viewportWidth === next.viewportWidth &&
        prev.viewportHeight < 500 === next.viewportHeight < 500
          ? prev
          : next,
      )
    }
    const schedule = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(measure)
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
    ro?.observe(hero)
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(raf)
      ro?.disconnect()
      window.removeEventListener('resize', schedule)
    }
  }, [])

  // Check times in node names: the server's clock first, then the visitor's, every minute
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const first = setTimeout(tick, 0)
    const timer = setInterval(tick, 60_000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }, [])

  const layout = useMemo(() => (frame ? arcLayout(frame, statuses) : null), [frame, statuses])
  const fallbacks = useMemo(
    () => (frame ? null : BANDS.map((b) => ({ band: b, layout: arcLayout(FALLBACK_FRAMES[b], statuses) }))),
    [frame, statuses],
  )
  const layoutRef = useRef(layout)
  useLayoutEffect(() => {
    layoutRef.current = layout
  })

  // ── Hero motion: sweep, success run, parallax (WAAPI and rAF on refs; no re-render) ──
  const mo = useRef({ vis: true, hov: false, was: false, due: 0, run: null as Run | null, px: 0, py: 0, tx: 0, ty: 0 })
  const sweepTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const driftFrame = useRef(0)

  const held = useCallback(() => {
    const a = document.activeElement
    const m = mo.current
    // '#top' is HERO_SECTION_ID (landing-ids.ts)
    return document.hidden || !m.vis || m.hov || !!(a && a.closest && a.closest('#top form, #top .nb'))
  }, [])

  const halt = useCallback(() => {
    const m = mo.current
    const r = m.run
    m.run = null
    if (!r) return
    // drop pings that have not started; the light fades out
    r.pings.forEach((x) => {
      const t = x.effect?.getComputedTiming()
      if (!t || t.progress == null) x.cancel()
    })
    const g = sweepRef.current
    try {
      r.a.pause()
      if (!g) throw new Error('no sweep')
      const f = g.animate([{ opacity: +getComputedStyle(g).opacity || 0 }, { opacity: 0 }], { duration: 180, fill: 'forwards' })
      f.onfinish = () => {
        r.a.cancel()
        f.cancel()
      }
    } catch {
      r.a.cancel()
    }
  }, [])

  const syncRef = useRef<() => void>(() => {})

  /** One light runs the arc end to end; each online node's halo pings as the light's centre passes it */
  const run = useCallback((big: boolean) => {
    const g = sweepRef.current
    const path = g?.querySelector('path')
    const L0 = layoutRef.current
    if (!g || typeof g.animate !== 'function' || !path || typeof path.getTotalLength !== 'function' || !L0) return
    clearTimeout(sweepTimer.current)
    const m = mo.current
    const old = m.run
    m.run = null
    if (old) {
      old.a.cancel()
      old.pings.forEach((x) => x.cancel())
    }
    const L = path.getTotalLength()
    if (!(L > 0)) return
    const seg = big ? L * 0.3 : L0.phone ? 70 : 160
    const dur = big ? 1500 : Math.round(Math.max(1300, Math.min(2600, L * 0.9)))
    const a = runLight(g, L, seg, 0, dur, 0.06)
    if (!a) return
    const pings: Animation[] = []
    sectionRef.current?.querySelectorAll<HTMLElement>('.arcl:not(.arcb) .halo').forEach((h) => {
      if (typeof h.animate !== 'function') return
      const pr = Math.min(1, ((+(h.dataset.f ?? 0) || 0) * L + seg / 2) / (L + seg))
      pings.push(
        h.animate(
          [
            { opacity: 0, transform: 'scale(.5)' },
            { opacity: 1, transform: 'scale(.9)', offset: 0.18 },
            { opacity: 0, transform: `scale(${big ? 2.3 : 1.9})` },
          ],
          { duration: big ? 1200 : 1000, delay: Math.round(timeAt(pr, 0.45, 0.3, 16) * dur), easing: SWEEP_EASE },
        ),
      )
    })
    const r: Run = { a, pings, big }
    m.run = r
    a.onfinish = () => {
      if (m.run === r) {
        m.run = null
        m.due = Date.now() + SWEEP_EVERY - dur
        syncRef.current()
      }
    }
  }, [])

  const sync = useCallback(() => {
    clearTimeout(sweepTimer.current)
    const m = mo.current
    if (prefersReducedMotion()) {
      halt()
      m.tx = m.ty = m.px = m.py = 0
      if (dotRef.current) dotRef.current.style.translate = ''
      return
    }
    if (held()) {
      if (m.run && !m.run.big) halt()
      m.was = true
      return
    }
    if (m.was) {
      m.was = false
      m.due = Math.max(m.due, Date.now() + 1200)
    }
    if (!m.run)
      sweepTimer.current = setTimeout(() => {
        if (!m.run && !held() && !prefersReducedMotion()) run(false)
      }, Math.max(0, m.due - Date.now()))
  }, [halt, held, run])
  useLayoutEffect(() => {
    syncRef.current = sync
  })

  // ── Flight: node -> system ──────────────────────────────────────────────
  const flight = useRef<{ frame: number; end: (() => void) | null; burst: Animation | null }>({ frame: 0, end: null, burst: null })
  const hlTimers = useRef<ReturnType<typeof setTimeout>[]>([])
  const hlEl = useRef<HTMLElement | null>(null)

  const clearHighlight = useCallback(() => {
    hlTimers.current.forEach(clearTimeout)
    hlTimers.current = []
    hlEl.current?.classList.remove('hl', 'hlo')
    hlEl.current = null
  }, [])

  const highlight = useCallback(
    (el: HTMLElement) => {
      clearHighlight()
      hlEl.current = el
      el.classList.add('hl')
      hlTimers.current = [
        setTimeout(() => {
          el.classList.add('hlo')
          hlTimers.current.push(setTimeout(() => el.classList.remove('hl', 'hlo'), HL_OUT_MS))
        }, HL_MS),
      ]
    },
    [clearHighlight],
  )

  /**
   * A light (head + three trailing echoes) flies a bowed curve from the node to the system while
   * the page scrolls to centre it (one eased camera move, 450-600ms; wheel, touch or keys hand the
   * scroll back). It bursts on arrival, then the highlight fires.
   */
  const fly = useCallback((from: Element, to: HTMLElement, done: () => void) => {
    const fl = flight.current
    const D = Array.from(flyRef.current?.children ?? []) as HTMLElement[]
    const ctr = (e: Element) => {
      const r = e.getBoundingClientRect()
      return [r.left + r.width / 2, r.top + r.height / 2]
    }
    cancelAnimationFrame(fl.frame)
    fl.end?.()
    fl.burst?.cancel()
    const p0 = ctr(from)
    const p1 = ctr(to)
    const y0 = window.scrollY
    const vh = window.innerHeight
    const y1 = Math.max(0, Math.min(document.documentElement.scrollHeight - vh, y0 + p1[1] - vh / 2))
    const dx = p1[0] - p0[0]
    const dy = p1[1] - y1 + y0 - p0[1]
    const g = dx < 0 ? -0.3 : 0.3
    const c = [p0[0] + dx / 2 - dy * g, p0[1] + dy / 2 + dx * g]
    const T = 450 + Math.min(150, Math.abs(y1 - y0) / 8)
    const t0 = performance.now()
    const EV = ['wheel', 'touchstart', 'keydown'] as const
    let cam = true
    const stop = () => {
      cam = false
    }
    const tr = (v: number, q: number[]) => {
      const w = 1 - v
      return `translate(${(w * w * p0[0] + 2 * v * w * c[0] + v * v * q[0]).toFixed(1)}px,${(w * w * p0[1] + 2 * v * w * c[1] + v * v * q[1]).toFixed(1)}px)`
    }
    const end = () => {
      fl.end = null
      EV.forEach((n) => window.removeEventListener(n, stop))
      D.forEach((d) => {
        d.style.opacity = '0'
      })
    }
    EV.forEach((n) => window.addEventListener(n, stop, { passive: true }))
    fl.end = end
    const step = (t1: number) => {
      const t = Math.min(1, (t1 - t0) / T)
      const u = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2
      if (cam) window.scrollTo(0, y0 + (y1 - y0) * u)
      const q = ctr(to) // aim where the target is now, so a hand-back scroll still lands on it
      D.forEach((d, k) => {
        d.style.transform = `${tr(Math.max(0, u - k * 0.06), q)} scale(${1 - k * 0.2})`
        d.style.opacity = String(Math.min(1, t * 8) * (1 - k * 0.28))
      })
      if (t < 1) {
        fl.frame = requestAnimationFrame(step)
        return
      }
      end()
      if (D[0] && typeof D[0].animate === 'function')
        fl.burst = D[0].animate(
          [
            { opacity: 1, transform: tr(1, q) },
            { opacity: 0, transform: `${tr(1, q)} scale(3.2)` },
          ],
          { duration: 320, easing: SWEEP_EASE },
        )
      done()
    }
    fl.frame = requestAnimationFrame(step)
  }, [])

  /** Activate a node: show the system in the Systems list, move focus there and highlight it */
  const pick = useCallback(
    (i: number) => {
      clearTimeout(leaveTimer.current)
      setAi(i)
      setHov(null)
      setPin(null)
      const system = systems[i]
      if (!system) return
      requestAnimationFrame(() => {
        const reduced = prefersReducedMotion()
        const el = document.getElementById(systemAnchorId(system.id))
        if (!el) {
          // The list is not there (yet): go to the Systems section
          document
            .getElementById(SYSTEMS_SECTION_ID)
            ?.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' })
          return
        }
        try {
          el.focus({ preventScroll: true })
        } catch {
          el.focus()
        }
        const from = nodeRefs.current[i]
        if (reduced || !from || !flyRef.current) {
          el.scrollIntoView({ block: 'center' })
          highlight(el)
        } else fly(from, el, () => highlight(el))
      })
    },
    [fly, highlight, systems],
  )

  // ── Listeners on #top and the document ─────────────────────────────────
  useEffect(() => {
    const top = sectionRef.current
    if (!top) return
    const m = mo.current
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const s = state.current
      if (s.hov != null || s.foc != null || s.pin != null) {
        clearTimeout(leaveTimer.current)
        setHov(null)
        setFoc(null)
        setPin(null)
      }
    }
    // A tap or click anywhere but a node or its label closes a pinned label
    const onDown = (e: PointerEvent) => {
      if (state.current.pin == null) return
      const t = e.target as Element | null
      if (!t?.closest?.('.nb, .tip')) setPin(null)
    }
    const onOver = (e: PointerEvent) => {
      const h = !!(e.target as Element | null)?.closest?.('.nb')
      if (h !== m.hov) {
        m.hov = h
        syncRef.current()
      }
    }
    const onOut = (e: PointerEvent) => {
      const h = !!(e.relatedTarget as Element | null)?.closest?.('.nb')
      if (h !== m.hov) {
        m.hov = h
        syncRef.current()
      }
    }
    const drift = () => {
      m.px += (m.tx - m.px) * 0.08
      m.py += (m.ty - m.py) * 0.08
      const done = Math.abs(m.tx - m.px) < 0.05 && Math.abs(m.ty - m.py) < 0.05
      if (done) {
        m.px = m.tx
        m.py = m.ty
      }
      if (dotRef.current) dotRef.current.style.translate = `${m.px.toFixed(2)}px ${m.py.toFixed(2)}px`
      driftFrame.current = done ? 0 : requestAnimationFrame(drift)
    }
    // Halftone parallax: a mouse pointer only (touch and pen never move it), <= 8px
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || prefersReducedMotion()) return
      const r = top.getBoundingClientRect()
      m.tx = -((e.clientX - r.left) / r.width - 0.5) * 16
      m.ty = -((e.clientY - r.top) / r.height - 0.5) * 12
      if (!driftFrame.current) driftFrame.current = requestAnimationFrame(drift)
    }
    const onLeave = () => {
      m.tx = 0
      m.ty = 0
      if ((m.px || m.py) && !driftFrame.current) driftFrame.current = requestAnimationFrame(drift)
    }
    // A logo that fails to load falls back to its initial tile (capturing: error does not bubble)
    const onImg = (e: Event) => {
      const img = e.target as HTMLElement | null
      if (img instanceof HTMLImageElement && img.hasAttribute('data-logo')) img.hidden = true
    }
    // Hero form sent: one longer, faster light runs the arc and every online halo pings
    const onSent = (e: Event) => {
      if ((e as CustomEvent<ContactSentDetail>).detail?.source !== 'hero' || prefersReducedMotion()) return
      run(true)
    }
    const onSync = () => syncRef.current()

    const ls: [EventTarget, string, EventListener, AddEventListenerOptions | boolean | undefined][] = [
      [document, 'keydown', onKey as EventListener, undefined],
      [document, 'pointerdown', onDown as EventListener, undefined],
      [document, 'visibilitychange', onSync, undefined],
      [top, 'pointerover', onOver as EventListener, undefined],
      [top, 'pointerout', onOut as EventListener, undefined],
      [top, 'focusin', onSync, undefined],
      [top, 'focusout', onSync, undefined],
      [top, 'pointermove', onMove as EventListener, undefined],
      [top, 'pointerleave', onLeave, undefined],
      [top, 'error', onImg, true],
      [top, CONTACT_SENT_EVENT, onSent, undefined],
    ]
    if (mq) ls.push([mq, 'change', onSync, undefined])
    ls.forEach(([t, n, f, o]) => t.addEventListener(n, f, o))
    top.querySelectorAll<HTMLImageElement>('img[data-logo]').forEach((im) => {
      if (im.complete && !im.naturalWidth) im.hidden = true // failed before mount
    })

    let io: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (es) => {
          m.vis = es[es.length - 1].isIntersecting
          syncRef.current()
        },
        { threshold: 0.15 },
      )
      io.observe(top)
    }
    // The nodes settle by ~1.9s: first sweep at 2.3s, then every 7s while nothing holds it
    m.due = Date.now() + FIRST_SWEEP
    // Entrance done: it never replays (re-renders, resizes)
    const entrance = setTimeout(() => top.setAttribute('data-in', ''), 2500)
    syncRef.current()

    const fl = flight.current
    return () => {
      ls.forEach(([t, n, f, o]) => t.removeEventListener(n, f, o))
      io?.disconnect()
      clearTimeout(entrance)
      clearTimeout(sweepTimer.current)
      clearTimeout(leaveTimer.current)
      cancelAnimationFrame(driftFrame.current)
      if (m.run) {
        m.run.a.cancel()
        m.run.pings.forEach((x) => x.cancel())
        m.run = null
      }
      cancelAnimationFrame(fl.frame)
      fl.end?.()
      clearHighlight()
    }
  }, [clearHighlight, run])

  // ── Render ─────────────────────────────────────────────────────────────
  const tipOf = (s: ArcSystem) => (s.status === 'online' ? s.name : `${s.name}, ${statusWord(s.status, copy.status).toLowerCase()}`)
  const focused = foc != null ? systems[foc] : null
  const nodeStatus = focused ? fillTemplateSentences(copy.focusText, { desc: focused.description }) : ''

  const renderLayer = (band: Band, L: ArcLayout, active: boolean) => {
    const interactive = active && !L.dots && N > 0
    return (
      <div key={band} className={cn('arcl', !active && `arcb arcb-${band}`)}>
        <svg aria-hidden="true" width="100%" height="100%" fill="none" className="arcs">
          <defs>
            <linearGradient id={`gw-${band}`} x1="0" x2="1">
              <stop offset="0" style={{ stopColor: 'var(--p)' }} />
              <stop offset="1" style={{ stopColor: 'var(--a)' }} />
            </linearGradient>
          </defs>
          {/* The arc: geometry and draw in CSS (.arc); these attributes are only a fallback */}
          <rect
            className="arc"
            x={L.cx - L.radius}
            y={L.apex}
            width={2 * L.radius}
            height={2 * L.radius + L.legs}
            rx={L.radius}
            ry={L.radius}
            stroke={`url(#gw-${band})`}
            strokeWidth={L.stroke}
            strokeLinecap="round"
          />
          {active && (
            <g ref={sweepRef} strokeLinecap="round" style={{ opacity: 0 }}>
              <path d={L.d} strokeWidth={L.sweep.glow} style={{ stroke: 'var(--a)', opacity: 0.7, filter: `blur(${L.sweep.blur}px)` }} />
              <path d={L.d} strokeWidth={L.sweep.core} style={{ stroke: 'color-mix(in srgb, #ffffff 80%, var(--a))' }} />
            </g>
          )}
        </svg>
        {/* The arc's systems: one composite widget (a single tab stop; arrows, Home and End move between
            systems). On phones, and when too crowded for 24px targets, the nodes are plain dots. */}
        <div
          className="arct"
          role={L.dots || N === 0 ? undefined : 'toolbar'}
          aria-label={L.dots || N === 0 ? undefined : copy.label}
          aria-hidden={L.dots || N === 0 ? true : undefined}
        >
          {systems.map((s, i) => {
            const n = L.nodes[i]
            const hot = active && (hov === i || foc === i || pin === i)
            const tip = tipOf(s)
            const label = labelLayout(L, i, { tip, desc: s.description, hot, status: s.status })
            const aria = `${s.name}, ${statusAria(statusText(s, copy.status, now))}`
            const face = nodeFace(s.status, n.size, L)
            return (
              <div
                key={s.id}
                className="node"
                style={
                  {
                    '--t': N > 1 ? (2 * i) / (N - 1) - 1 : 0,
                    animationDelay: `${n.delay}ms`,
                    zIndex: hot ? 2 : undefined,
                  } as React.CSSProperties
                }
              >
                {s.status === 'online' && (
                  <span
                    className="halo"
                    data-f={n.f.toFixed(4)}
                    aria-hidden="true"
                    style={{ left: -n.halo / 2, top: -n.halo / 2, width: n.halo, height: n.halo }}
                  />
                )}
                {L.dots ? (
                  <span aria-hidden="true" className="ndot" style={face} />
                ) : (
                  <button
                    type="button"
                    className="nb"
                    ref={
                      active
                        ? (el) => {
                            nodeRefs.current[i] = el
                          }
                        : undefined
                    }
                    tabIndex={interactive && i === Math.min(ai, N - 1) ? 0 : -1}
                    aria-label={aria}
                    style={{ width: L.hit, height: L.hit, margin: `${-L.hit / 2}px 0 0 ${-L.hit / 2}px` }}
                    onPointerDown={(e) => {
                      lastPointer.current = e.pointerType
                    }}
                    onClick={() => {
                      const p = lastPointer.current
                      lastPointer.current = ''
                      // Touch and pen: the first tap shows the label, a second tap activates
                      if ((p === 'touch' || p === 'pen') && state.current.pin !== i) {
                        clearTimeout(leaveTimer.current)
                        setAi(i)
                        setPin(i)
                        return
                      }
                      pick(i)
                    }}
                    onKeyDown={(e) => {
                      const j = rovingTarget(e.key, i, N)
                      if (j === null) return
                      e.preventDefault()
                      setAi(j)
                      nodeRefs.current[j]?.focus()
                    }}
                    onPointerEnter={(e) => {
                      if (e.pointerType !== 'mouse') return
                      clearTimeout(leaveTimer.current)
                      setHov(i)
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType !== 'mouse') return
                      clearTimeout(leaveTimer.current)
                      leaveTimer.current = setTimeout(() => setHov(null), 160)
                    }}
                    onFocus={(e) => {
                      // announce only for keyboard focus; a click or tap that focuses the button stays silent
                      let kb = true
                      try {
                        kb = e.currentTarget.matches(':focus-visible')
                      } catch {
                        kb = true
                      }
                      setAi(i)
                      if (kb) setFoc(i)
                    }}
                    onBlur={() => {
                      setFoc((f) => (f === i ? null : f))
                      setPin((p) => (p === i ? null : p))
                    }}
                  >
                    <span className="nd" style={face} />
                  </button>
                )}
                {label.visible && (
                  <span
                    aria-hidden="true"
                    className="tip"
                    style={label.style}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') clearTimeout(leaveTimer.current)
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType !== 'mouse') return
                      clearTimeout(leaveTimer.current)
                      leaveTimer.current = setTimeout(() => setHov(null), 160)
                    }}
                  >
                    {tip}
                    {label.showDesc && <span className="tipd">{s.description}</span>}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  const band = frame ? bandOf(frame) : null

  return (
    <>
      <section id={HERO_SECTION_ID} ref={sectionRef} aria-labelledby={HERO_TITLE_ID} className="htop">
        {/* Halftone field: drifts up to 8px against a mouse pointer; bleeds 12px past the edges so the drift never shows a seam */}
        <div ref={dotRef} aria-hidden="true" className="hdots" />
        {/* One keyed list in both states, so the active band's layer survives hydration and updates in place */}
        {(layout && band ? [{ band, layout, active: true }] : (fallbacks ?? []).map((f) => ({ ...f, active: false }))).map((l) =>
          renderLayer(l.band, l.layout, l.active),
        )}
        {/* Polite announcements come only from keyboard focus on the arc (never mouse hover) */}
        <p aria-live="polite" className="sr">
          {nodeStatus}
        </p>
        <div ref={heroRef} className="hin">
          {children}
        </div>
      </section>
      {/* Arc node -> system: a light (head + three trailing echoes) flies from the node to the card */}
      <span ref={flyRef} aria-hidden="true" className="fly">
        <i className="fy" />
        <i className="fy" />
        <i className="fy" />
        <i className="fy" />
      </span>
    </>
  )
}

