/**
 * The spine (SHOWCASE-PLAN §1.3): the hub's signal as one line down the left of the page. Client
 * only, no React. Each section that carries a segment of it (Systems: ScrollMotion; Contact: its
 * own island) calls `attachSpine` once for its own section element.
 *
 * Markup it drives (server-rendered complete; landing.css "Spine"):
 * - `.spn`: the line (a direct child of the section);
 * - `.spn-h`: its head light (a direct child; hidden unless the section has `.rl` or `.rj`);
 * - `.spn-n` (and `.spn-end`): nodes on the line; `.off` = not lit yet (only ever set here).
 *
 * Modes, picked on the section:
 * - `.rl`: CSS view timelines grow the line and move the head (landing.css; it runs them before
 *   hydration too wherever the `scripting` media feature reports scripts);
 * - `.rj`: no animation-timeline support: the same from a rAF-throttled scroll progress, only while
 *   the section is near the viewport (line scaleY, head translateY);
 * - neither: reduced motion (or `.rm` on an ancestor): drawn complete, every node lit, no head.
 *
 * Nodes are one-shot: a node lights the first time it is at or above the 65vh line (where the head
 * rides) and stays lit; scrolling back up shrinks the line, never the nodes. The observer's huge top
 * margin counts "anywhere above the line" as reached, so an instant jump past a node (an in-page
 * link, the End key, a `?next=` return) lights it without the visitor scrolling back.
 */
import { onReducedMotionChange, reducedMotionNow } from './motion'

/** Where the head rides (and nodes light): this share of the viewport height from its top */
export const SPINE_LINE = 0.65
/** Lights a node at or above the 65vh line: the root's bottom pulled up 35% */
export const SPINE_NODE_MARGIN = '100000px 0px -35% 0px'
/** The heads hand over at a seam: one fades out over its last, the next in over its first px */
export const HANDOVER_PX = 24
/** Not lit yet (set by attachSpine only) */
const OFF = 'off'
/** Nodes armed while visible: their light switches off without its transition */
const QUIET = 'spn-q'

export interface SpineOpts {
  /** px from the section top where the line starts (read at measure time) */
  start: () => number
  /** px from the section top where the line ends (read at measure time) */
  end: () => number
  /** Fired once per node when it first lights (never for nodes lit at mount) */
  onLit?: (node: HTMLElement) => void
  /** Called once at mount with the nodes already at or above the line (lit, never armed) */
  atMount?: (lit: HTMLElement[]) => void
  /**
   * A segment that continues another (Contact after Systems): its head fades in over its first
   * HANDOVER_PX while the previous segment's head fades out over its last, so the seam never shows
   * two heads (`.rj`; the CSS path does the same in its keyframes)
   */
  headIn?: boolean
}

/** Attach the spine to `section`. Returns the cleanup, which restores the complete static state. */
export function attachSpine(section: HTMLElement, opts: SpineOpts): () => void {
  const kids = (q: string) => Array.from(section.querySelectorAll<HTMLElement>(q))
  const lines = kids(':scope > .spn')
  const heads = kids(':scope > .spn-h')
  const nodes = kids('.spn-n, .spn-end')
  const reduced = (now = reducedMotionNow()) => now || !!section.closest('.rm')
  const hasIO = typeof IntersectionObserver !== 'undefined'

  // ── Line and head: scroll-linked (CSS view timeline, or rAF progress) ──
  let near = false
  let frame = 0
  let top0 = 0
  let top1 = 1
  const measure = () => {
    top0 = opts.start()
    top1 = opts.end()
  }
  const progress = () => {
    frame = 0
    if (!section.classList.contains('rj')) return
    const r = section.getBoundingClientRect()
    const k = window.innerHeight * SPINE_LINE
    const len = top1 - top0 || 1
    const v = Math.max(0, Math.min(1, (k - r.top - top0) / len))
    const f = Math.min(0.5, HANDOVER_PX / len)
    lines.forEach((e) => (e.style.transform = `scaleY(${v.toFixed(4)})`))
    heads.forEach((e) => {
      e.style.transform = `translateY(${((v - 1) * 100).toFixed(2)}%)`
      // the head hands over to the next segment's head over its last HANDOVER_PX (no double dot),
      // and a continuing segment's head takes over over its first
      e.style.opacity = v > 1 - f ? ((1 - v) / f).toFixed(3) : opts.headIn && v < f ? (v / f).toFixed(3) : ''
    })
  }
  const onScroll = () => {
    if (!frame && near && section.classList.contains('rj')) frame = requestAnimationFrame(progress)
  }
  const clearLine = () => {
    lines.concat(heads).forEach((e) => {
      e.style.transform = ''
      e.style.opacity = ''
    })
  }

  // ── Nodes: one-shot ────────────────────────────────────────────────────
  let nodeIO: IntersectionObserver | null = null
  const lightAll = () => {
    nodeIO?.disconnect()
    nodeIO = null
    nodes.forEach((n) => n.classList.remove(OFF))
  }
  let quiet = 0

  /** `rmNow`: the reduced-motion preference when it has just changed (else read live) */
  const mode = (rmNow?: boolean) => {
    const rd = reduced(rmNow)
    const css =
      !rd && typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('animation-timeline: view()')
    section.classList.toggle('rl', css)
    section.classList.toggle('rj', !rd && !css)
    if (rd) {
      clearLine()
      lightAll()
    } else onScroll()
  }

  const visIO = hasIO
    ? new IntersectionObserver(
        (es) => {
          near = es[es.length - 1].isIntersecting
          onScroll()
        },
        { rootMargin: '100% 0px' },
      )
    : null
  if (visIO) visIO.observe(section)
  else near = true
  const onResize = () => {
    measure()
    onScroll()
  }
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null
  ro?.observe(section)
  measure()
  mode()

  // Arm the nodes below the line (only with motion and IntersectionObserver); the rest stay lit
  const litAtMount: HTMLElement[] = []
  if (!reduced() && hasIO) {
    const vh = window.innerHeight
    const k = vh * SPINE_LINE
    const armed: HTMLElement[] = []
    for (const n of nodes) {
      const r = n.getBoundingClientRect()
      if (r.top + r.height / 2 > k) armed.push(n)
      else litAtMount.push(n)
    }
    if (armed.length) {
      // A node already painted on screen goes dark without its fade (no visible un-lighting)
      if (armed.some((n) => n.getBoundingClientRect().top < vh)) {
        section.classList.add(QUIET)
        quiet = requestAnimationFrame(() => {
          quiet = requestAnimationFrame(() => section.classList.remove(QUIET))
        })
      }
      armed.forEach((n) => n.classList.add(OFF))
      nodeIO = new IntersectionObserver(
        (es) => {
          for (const e of es) {
            const n = e.target as HTMLElement
            if (!e.isIntersecting || !n.classList.contains(OFF)) continue
            nodeIO?.unobserve(n)
            n.classList.remove(OFF)
            opts.onLit?.(n)
          }
        },
        { rootMargin: SPINE_NODE_MARGIN },
      )
      armed.forEach((n) => nodeIO!.observe(n))
    }
  } else litAtMount.push(...nodes)
  opts.atMount?.(litAtMount)

  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
  // The visitor switches reduced motion on (or off) mid-session; lit nodes are never re-armed
  const offReduced = onReducedMotionChange(mode)
  return () => {
    cancelAnimationFrame(frame)
    cancelAnimationFrame(quiet)
    visIO?.disconnect()
    ro?.disconnect()
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', onScroll)
    offReduced()
    // Back to the finished, static look (a remount arms afresh)
    section.classList.remove('rl', 'rj', QUIET)
    clearLine()
    lightAll()
  }
}
