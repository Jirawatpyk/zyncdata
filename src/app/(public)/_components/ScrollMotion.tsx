'use client'

import { useEffect } from 'react'
import { arcLayout } from './arc-geometry'
import { HERO_SECTION_ID, SYSTEMS_SECTION_ID } from './landing-ids'
import { EASE_OUT, prefersReducedMotion } from './motion'

/** A row armed for its reveal: its columns wait hidden (landing.css `.rv0 > div`) */
const ARMED = 'rv0'
/** IntersectionObserver never reported: show everything */
const IO_FALLBACK_MS = 1500

/** Rise and fade an element in once (WAAPI; the first frame holds through the delay) */
function rise(el: Element | null | undefined, y: number, duration: number, delay: number) {
  if (!el || typeof (el as HTMLElement).animate !== 'function') return
  ;(el as HTMLElement).animate([{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: 'none' }], {
    duration,
    delay,
    easing: EASE_OUT,
    fill: 'backwards',
  })
}

/**
 * Scroll motion for the Systems section (comp stage 2, LandingC.dc.html). Renders nothing and
 * receives no data: the rail, its tip light, the row nodes and the rows are server-rendered in
 * their finished state (no JS, reduced motion: complete and static). Once mounted it
 * - picks the rail mode: `.rl` (CSS view timelines draw the rail, move the tip light and light
 *   each row's node; landing.css already runs them before hydration wherever the `scripting`
 *   media feature reports scripts, so `.rl` matters only where it does not) or `.rj` (the same
 *   from a rAF-throttled scroll progress, only while the section is near the viewport, for
 *   browsers without animation-timeline);
 * - arms (hides) the rows that start below the fold and reveals each once as it enters view
 *   (its top 10% above the viewport's bottom edge):
 *   the pillar column, then the live cards, then the pipeline chips (35ms apart, 300ms cap).
 *   Never replays; focus entering an armed row (keyboard, or the arc's node -> card flight)
 *   reveals it at once; if IntersectionObserver never reports, everything shows after 1.5s;
 * - hides the legs' end caps when the hero is shorter than the arch (its legs never reach the
 *   section).
 */
export default function ScrollMotion() {
  useEffect(() => {
    const s = document.getElementById(SYSTEMS_SECTION_ID)
    if (!s) return
    const hero = document.getElementById(HERO_SECTION_ID)
    const all = (q: string, e: ParentNode = s) => Array.from(e.querySelectorAll<HTMLElement>(q))
    const rails = all('.rail')
    const heads = all('.rh')
    const nodes = all('.rn')
    const reduced = () => prefersReducedMotion() || !!s.closest('.rm')
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
    const hasIO = typeof IntersectionObserver !== 'undefined'

    // ── Rows: armed once, revealed once ──────────────────────────────────
    const pend = new Set<Element>()
    let rowIO: IntersectionObserver | null = null
    const show = (row: Element, now: boolean) => {
      if (!pend.delete(row)) return
      rowIO?.unobserve(row)
      row.classList.remove(ARMED)
      if (now) return
      const [col, body] = all(':scope > div', row)
      rise(col, 16, 560, 0)
      let d = 80
      for (const c of Array.from(body?.children ?? [])) {
        if (c.classList.contains('pipe')) {
          const chips = all('li', c)
          const st = chips.length > 1 ? Math.min(35, 300 / (chips.length - 1)) : 0
          rise(c.firstElementChild, 8, 400, d)
          chips.forEach((li, i) => rise(li, 8, 400, d + 40 + i * st))
        } else {
          for (const li of c.classList.contains('plist') ? all(':scope > li', c) : [c]) {
            rise(li, 16, 520, d)
            d = Math.min(d + 70, 300)
          }
        }
      }
    }
    const showAll = () => Array.from(pend).forEach((r) => show(r, true))
    const onFocus = (e: FocusEvent) => {
      const row = (e.target as Element | null)?.closest?.('.row')
      if (row) show(row, false)
    }

    // ── Rail: scroll-linked (CSS view timeline, or rAF progress) ──────────
    let near = false
    let frame = 0
    let tops: number[] = []
    const measure = () => {
      const t = s.getBoundingClientRect().top
      tops = nodes.map((n) => n.getBoundingClientRect().top - t)
    }
    const railJs = () => {
      frame = 0
      if (!s.classList.contains('rj')) return
      const r = s.getBoundingClientRect()
      const k = window.innerHeight * 0.65
      const v = Math.max(0, Math.min(1, (k - r.top) / (r.height || 1)))
      rails.forEach((e) => (e.style.transform = `scaleY(${v.toFixed(4)})`))
      heads.forEach((e) => (e.style.transform = `translateY(${((v - 1) * 100).toFixed(2)}%)`))
      nodes.forEach((e, i) => e.classList.toggle('off', r.top + (tops[i] ?? 0) > k))
    }
    const onScroll = () => {
      if (!frame && near && s.classList.contains('rj')) frame = requestAnimationFrame(railJs)
    }
    const mode = () => {
      const rd = reduced()
      const css = !rd && typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('animation-timeline: view()')
      s.classList.toggle('rl', css)
      s.classList.toggle('rj', !rd && !css)
      if (rd) {
        rails.concat(heads).forEach((e) => (e.style.transform = ''))
        nodes.forEach((e) => e.classList.remove('off'))
        showAll()
      } else onScroll()
    }

    // The legs reach the section only when the hero is at least as tall as the arch's centre line
    const stub = () => {
      if (!hero) return
      const h = hero.offsetHeight
      const L = arcLayout({ width: hero.clientWidth, height: h, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight }, [])
      s.classList.toggle('nostub', !L.phone && h < L.cy)
    }
    const onResize = () => {
      stub()
      measure()
      onScroll()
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
    if (visIO) visIO.observe(s)
    else near = true
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null
    ro?.observe(s)
    if (hero) ro?.observe(hero)
    stub()
    measure()
    mode()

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

    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    s.addEventListener('focusin', onFocus)
    mq?.addEventListener?.('change', mode)
    return () => {
      clearTimeout(fallback)
      cancelAnimationFrame(frame)
      rowIO?.disconnect()
      visIO?.disconnect()
      ro?.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      s.removeEventListener('focusin', onFocus)
      mq?.removeEventListener?.('change', mode)
      // Back to the finished, static look (a remount arms afresh)
      showAll()
      s.classList.remove('rl', 'rj', 'nostub')
      rails.concat(heads).forEach((e) => (e.style.transform = ''))
      nodes.forEach((e) => e.classList.remove('off'))
    }
  }, [])
  return null
}
