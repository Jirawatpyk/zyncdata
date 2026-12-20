'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { bowlGeometry, type BowlGeometry } from './bowl-geometry'
import { CONTACT_SENT_EVENT, EASE_OUT, prefersReducedMotion, runLight, type ContactSentDetail } from './motion'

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
/** IO thresholds, every 5% (the bowl shows once the panel's bottom edge is within 40px of view) */
const THRESHOLDS = Array.from({ length: 21 }, (_, i) => i / 20)

function sameGeometry(a: BowlGeometry, b: BowlGeometry) {
  return a.d === b.d && a.padX === b.padX && a.padB === b.padB && a.height === b.height && a.stroke === b.stroke
}

function BowlSvg({ geometry, gradientId, className, svgRef }: {
  geometry: BowlGeometry
  gradientId: string
  className: string
  svgRef?: React.Ref<SVGSVGElement>
}) {
  const { d, height, viewWidth } = geometry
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
      <path d={d} stroke={`url(#${gradientId})`} strokeWidth={geometry.stroke} strokeLinecap="round" />
      {svgRef && (
        <g strokeLinecap="round" style={{ opacity: 0 }}>
          <path d={d} strokeWidth={geometry.glow} style={{ stroke: 'var(--a)', opacity: 0.7, filter: `blur(${geometry.blur}px)` }} />
          <path d={d} strokeWidth={geometry.core} style={{ stroke: 'color-mix(in srgb, #ffffff 80%, var(--a))' }} />
        </g>
      )}
    </svg>
  )
}

/**
 * The closing panel (charcoal, rounded) and its bowl: the AI arc returns as a bowl under the
 * contact form, its legs running up past the panel's top edge when there is room beside the
 * content. Geometry follows the measured page width (ResizeObserver). The bowl draws itself once
 * when the panel comes into view (only if it started below the fold), and a light runs it when
 * the closing form is sent (`dx:sent` with source 'closing'). Reduced motion: complete and static.
 */
export default function ClosingBowl({ children }: { children: ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const [geometry, setGeometry] = useState<BowlGeometry | null>(null)
  /** Drawn (or never armed): the entrance never replays */
  const shown = useRef(false)
  /** Reveal the armed bowl: `now` skips the draw. Set while armed. */
  const reveal = useRef<((now: boolean) => void) | null>(null)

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
      prefersReducedMotion() ||
      panel.getBoundingClientRect().top <= window.innerHeight
    ) {
      shown.current = true
      return
    }
    const length = Math.ceil(path.getTotalLength())
    // The armed dash stops a round cap short of the panel's top edge; gap + cap: a bowl with no
    // hidden legs shows nothing either
    const cap = geometry.stroke / 2 + 1
    const clear = () => {
      path.style.strokeDasharray = ''
      path.style.strokeDashoffset = ''
    }
    path.style.strokeDasharray = `${length} ${length + cap}`
    path.style.strokeDashoffset = String(length - hiddenAbove() + cap)

    let reported = false
    const show = (now: boolean) => {
      if (shown.current) return
      shown.current = true
      reveal.current = null
      io.disconnect()
      clearTimeout(fallback)
      window.removeEventListener('scroll', onScroll)
      const a = hiddenAbove()
      // Reduced motion switched on after arming: reveal complete, no draw
      if (now || typeof path.animate !== 'function' || prefersReducedMotion()) return clear()
      path.animate([{ strokeDashoffset: length - a + cap }, { strokeDashoffset: a }], {
        duration: DRAW_MS,
        easing: EASE_OUT,
      }).onfinish = clear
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
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
    const onMotionChange = () => {
      if (mq?.matches) show(true)
    }
    mq?.addEventListener?.('change', onMotionChange)
    return () => {
      io.disconnect()
      clearTimeout(fallback)
      window.removeEventListener('scroll', onScroll)
      mq?.removeEventListener?.('change', onMotionChange)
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
      if (detail?.source !== 'closing' || prefersReducedMotion()) return
      const group = svgRef.current?.querySelector('g')
      const path = group?.querySelector('path')
      if (!group || !path || typeof path.getTotalLength !== 'function') return
      reveal.current?.(true) // the bowl is drawn before its light runs
      const length = path.getTotalLength()
      const a = hiddenAbove()
      runLight(group, length, (length - 2 * a) * 0.3, a, 1600, 0.08)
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
        <BowlSvg geometry={geometry} gradientId="gx" className="bowl" svgRef={svgRef} />
      ) : (
        FALLBACKS.map(({ band, geometry: fallback }) => (
          <BowlSvg key={band} geometry={fallback} gradientId={`gx-${band}`} className={`bowl bowl-${band}`} />
        ))
      )}
      {children}
    </div>
  )
}
