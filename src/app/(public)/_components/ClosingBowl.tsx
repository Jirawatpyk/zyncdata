'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { LazyMotion, MotionConfig } from 'motion/react'
import * as m from 'motion/react-m'
import { bowlGeometry, type BowlGeometry } from './bowl-geometry'
import {
  CONTACT_SENT_EVENT,
  EASE_OUT_CURVE,
  LIGHT_CURVE,
  loadMotionFeatures,
  onReducedMotionChange,
  reducedMotionNow,
  type ContactSentDetail,
} from './motion'

/**
 * Before the island has measured the page (server render, no JS), each CSS band shows a bowl
 * computed for a typical width, so the panel is complete and static without script.
 */
const FALLBACKS = [
  { band: 'm', geometry: bowlGeometry(390, 390, 844) },
  { band: 't', geometry: bowlGeometry(820, 820, 1180) },
  { band: 'd', geometry: bowlGeometry(1440, 1440, 900) },
] as const

/** The bowl's draw on entering view (comp: 750ms ease-out; the leg starts on the first frame) */
const DRAW_MS = 750
/** The success light's run along the bowl */
export const LIGHT_MS = 1600
/** Unmount deadlines: Motion's features load async, so completion never waits on Motion */
const DONE_PAD_MS = 100
/** IO thresholds, every 5% (the bowl shows once the panel's bottom edge is within 40px of view) */
const THRESHOLDS = Array.from({ length: 21 }, (_, i) => i / 20)

function sameGeometry(a: BowlGeometry, b: BowlGeometry) {
  return a.d === b.d && a.padX === b.padX && a.padB === b.padB && a.height === b.height && a.stroke === b.stroke
}

/**
 * The bowl's draw (Motion `pathLength`, fractions of the path): `from` while armed (only the part
 * hidden above the panel is drawn), then to `to` once `go`. Null: the plain, complete path.
 */
type Draw = { key: number; from: number; to: number; go: boolean }
/** The success light (Motion `pathLength`/`pathOffset`, fractions): a `len` dash from `from` to `to` */
type Light = { key: number; len: number; from: number; to: number }

function BowlSvg({ geometry, gradientId, className, svgRef, draw = null, light = null, onLightDone }: {
  geometry: BowlGeometry
  gradientId: string
  className: string
  svgRef?: React.Ref<SVGSVGElement>
  draw?: Draw | null
  light?: Light | null
  onLightDone?: () => void
}) {
  const { d, height, viewWidth } = geometry
  const stroke = `url(#${gradientId})`
  // pathSpacing 1: one dash per run (Motion's default gap would repeat it at the path's far end)
  const run = light && { pathLength: light.len, pathSpacing: 1, pathOffset: light.from }
  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      className={className}
      width="100%"
      height={height}
      viewBox={`0 0 ${viewWidth} ${height}`}
      preserveAspectRatio="xMidYMax meet"
      fill="none"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="1">
          <stop offset="0" style={{ stopColor: 'var(--p)' }} />
          <stop offset="1" style={{ stopColor: 'var(--a)' }} />
        </linearGradient>
      </defs>
      {draw ? (
        <m.path
          key={draw.key}
          d={d}
          stroke={stroke}
          strokeWidth={geometry.stroke}
          strokeLinecap="round"
          data-draw={draw.go ? 'drawing' : 'armed'}
          // a zero-length dash would still paint its round cap: hidden until it grows
          initial={{ pathLength: draw.from, opacity: draw.from > 0 ? 1 : 0 }}
          animate={draw.go ? { pathLength: draw.to, opacity: 1 } : undefined}
          transition={{ pathLength: { duration: DRAW_MS / 1000, ease: EASE_OUT_CURVE }, opacity: { duration: 0 } }}
        />
      ) : (
        <path d={d} stroke={stroke} strokeWidth={geometry.stroke} strokeLinecap="round" />
      )}
      {light && run && (
        <m.g
          key={light.key}
          className="bowl-light"
          strokeLinecap="round"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 1, 1, 0] }}
          transition={{ duration: LIGHT_MS / 1000, times: [0, 0.08, 0.9, 1], ease: 'linear' }}
          onAnimationComplete={onLightDone}
        >
          <m.path
            d={d}
            strokeWidth={geometry.glow}
            style={{ stroke: 'var(--a)', opacity: 0.7, filter: `blur(${geometry.blur}px)` }}
            initial={run}
            animate={{ pathOffset: light.to }}
            transition={{ duration: LIGHT_MS / 1000, ease: LIGHT_CURVE }}
          />
          <m.path
            d={d}
            strokeWidth={geometry.core}
            style={{ stroke: 'color-mix(in srgb, #ffffff 80%, var(--a))' }}
            initial={run}
            animate={{ pathOffset: light.to }}
            transition={{ duration: LIGHT_MS / 1000, ease: LIGHT_CURVE }}
          />
        </m.g>
      )}
    </svg>
  )
}

/**
 * The closing panel (charcoal, rounded) and its bowl: the AI arc returns as a bowl under the
 * contact form, its legs running up past the panel's top edge when there is room beside the
 * content. Geometry follows the measured page width (ResizeObserver). The bowl draws itself once
 * when the panel comes into view (only if it started below the fold), and a light runs it when
 * the closing form is sent (`dx:sent` with source 'closing'). Both are Motion `m.path`s
 * (LazyMotion, features loaded async); timers, not Motion, end them, so the bowl is never left
 * half drawn. Reduced motion (Motion's live state, or `.rm`): complete and static.
 */
export default function ClosingBowl({ children }: { children: ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [geometry, setGeometry] = useState<BowlGeometry | null>(null)
  /** Drawn (or never armed): the entrance never replays */
  const shown = useRef(false)
  /** Reveal the armed bowl: `now` skips the draw. Set while armed. */
  const reveal = useRef<((now: boolean) => void) | null>(null)
  const [draw, setDraw] = useState<Draw | null>(null)
  const [light, setLight] = useState<Light | null>(null)
  const keys = useRef(0)
  const drawDone = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const lightDone = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(
    () => () => {
      clearTimeout(drawDone.current)
      clearTimeout(lightDone.current)
    },
    [],
  )
  /** Reduced motion now: the visitor's preference (Motion's state) or the page's `.rm` mode */
  const calm = () => reducedMotionNow() || !!panelRef.current?.closest('.rm')

  // Measure: page width (without the scrollbar) and the window bands
  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    let frame = 0
    const measure = () => {
      const root = panel.closest<HTMLElement>('.dx')
      const pageWidth = root?.clientWidth || document.documentElement.clientWidth || window.innerWidth
      const next = bowlGeometry(pageWidth, window.innerWidth, window.innerHeight)
      setGeometry((prev) => (prev && sameGeometry(prev, next) ? prev : next))
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null
    ro?.observe(panel)
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      ro?.disconnect()
      window.removeEventListener('resize', schedule)
    }
  }, [])

  // Svg units of the bowl hidden above the panel (its legs start out of view)
  const hiddenAbove = () => {
    const svg = svgRef.current
    const panel = panelRef.current
    if (!svg || !panel) return 0
    const r = svg.getBoundingClientRect()
    const viewWidth = svg.viewBox?.baseVal?.width ?? 0
    const scale = r.width && viewWidth ? viewWidth / r.width : 1
    return Math.max(0, panel.getBoundingClientRect().top - r.top) * scale
  }

  // Arm the draw once: only when the panel starts below the fold, with motion and IO available
  useEffect(() => {
    if (!geometry || shown.current) return
    const panel = panelRef.current
    const path = svgRef.current?.querySelector<SVGPathElement>(':scope > path')
    if (
      !panel ||
      !path ||
      typeof path.getTotalLength !== 'function' ||
      typeof IntersectionObserver === 'undefined' ||
      calm() ||
      panel.getBoundingClientRect().top <= window.innerHeight
    ) {
      shown.current = true
      return
    }
    const length = path.getTotalLength()
    if (!(length > 0)) {
      shown.current = true
      return
    }
    const frac = (units: number) => Math.min(1, Math.max(0, units / length))
    // The armed dash stops a round cap short of the panel's top edge (a bowl with no hidden legs
    // shows nothing either)
    const cap = geometry.stroke / 2 + 1
    const clear = () => setDraw(null)
    setDraw({ key: ++keys.current, from: frac(hiddenAbove() - cap), to: 1, go: false })

    let reported = false
    const show = (now: boolean) => {
      if (shown.current) return
      shown.current = true
      reveal.current = null
      io.disconnect()
      clearTimeout(fallback)
      window.removeEventListener('scroll', onScroll)
      // Reduced motion switched on after arming: reveal complete, no draw
      if (now || calm()) return clear()
      const to = frac(length - hiddenAbove())
      setDraw((dr) => dr && { ...dr, to, go: true })
      drawDone.current = setTimeout(clear, DRAW_MS + DONE_PAD_MS)
    }
    const io = new IntersectionObserver(
      (entries) => {
        reported = true
        for (const e of entries) {
          if (e.isIntersecting && e.boundingClientRect.bottom - e.intersectionRect.bottom < 40) show(false)
          // already scrolled past (above the viewport): complete at once
          else if (!e.isIntersecting && e.boundingClientRect && e.boundingClientRect.bottom <= 0) show(true)
        }
      },
      { threshold: THRESHOLDS },
    )
    io.observe(panel)
    // IO only calls back when a threshold is crossed, so an instant jump (a scrollbar drag, a
    // programmatic scroll) can leave the panel in view, or scrolled past, with no callback. Each
    // scroll re-checks the panel where it is now (scroll events come at most once a frame).
    const onScroll = () => {
      const r = panel.getBoundingClientRect()
      const vh = window.innerHeight
      if (r.bottom <= 0) show(true) // scrolled past: complete, nothing to watch draw
      else if (r.top < vh && r.bottom - vh < 40) show(false)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    // IO never reported: show it
    const fallback = setTimeout(() => {
      if (!reported) show(true)
    }, 1500)
    reveal.current = show
    // The visitor turns reduced motion on while the bowl is armed: show it at once, undrawn
    const offReduced = onReducedMotionChange((reduced) => {
      if (reduced) show(true)
    })
    return () => {
      io.disconnect()
      clearTimeout(fallback)
      window.removeEventListener('scroll', onScroll)
      offReduced()
      // A new geometry (resize) or unmount while armed: drop the dash; the effect re-arms if needed
      if (!shown.current) clear()
      reveal.current = null
    }
  }, [geometry])

  // Closing form sent: one light runs the bowl's visible length (panel top on the left, to the right)
  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const onSent = (event: Event) => {
      const detail = (event as CustomEvent<ContactSentDetail>).detail
      if (detail?.source !== 'closing' || calm()) return
      const path = svgRef.current?.querySelector<SVGPathElement>(':scope > path')
      if (!path || typeof path.getTotalLength !== 'function') return
      reveal.current?.(true) // the bowl is drawn before its light runs
      const L = path.getTotalLength()
      if (!(L > 0)) return
      // a dash 30% of the visible bowl enters at the panel's top edge (a: the units hidden above
      // it) on the left and leaves there on the right
      const a = hiddenAbove()
      const seg = (L - 2 * a) * 0.3
      setLight({ key: ++keys.current, len: seg / L, from: (a - seg) / L, to: (L - a) / L })
      clearTimeout(lightDone.current)
      lightDone.current = setTimeout(() => setLight(null), LIGHT_MS + DONE_PAD_MS)
    }
    panel.addEventListener(CONTACT_SENT_EVENT, onSent)
    return () => panel.removeEventListener(CONTACT_SENT_EVENT, onSent)
  }, [])

  const style = geometry
    ? ({ '--bx': `${geometry.padX}px`, '--bb': `${geometry.padB}px` } as CSSProperties)
    : undefined

  return (
    <div ref={panelRef} className="dk cpanel" style={style}>
      <div aria-hidden="true" className="cpdots" />
      {geometry ? (
        <LazyMotion features={loadMotionFeatures} strict>
          <MotionConfig reducedMotion="user">
            <BowlSvg
              geometry={geometry}
              gradientId="gx"
              className="bowl"
              svgRef={svgRef}
              draw={draw}
              light={light}
              onLightDone={() => setLight(null)}
            />
          </MotionConfig>
        </LazyMotion>
      ) : (
        FALLBACKS.map(({ band, geometry: fallback }) => (
          <BowlSvg key={band} geometry={fallback} gradientId={`gx-${band}`} className={`bowl bowl-${band}`} />
        ))
      )}
      {children}
    </div>
  )
}
