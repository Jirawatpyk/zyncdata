/**
 * Small shared motion helpers for the landing islands (closing bowl now; the hero arc reuses them).
 * Ported from the comp's class component (LandingC.dc.html). No library: Web Animations, IO, rAF.
 */

/** The comp's ease-out for entrances and draws */
export const EASE_OUT = 'cubic-bezier(.16,1,.3,1)'

/** Reduced motion: no light runs, draws or rises; everything renders complete */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Phone layout (comp `mobOf`): a narrow window, or a short (landscape phone) one below 1280 */
export function isPhoneLayout(viewportWidth: number, viewportHeight: number): boolean {
  return viewportWidth < 768 || (viewportHeight < 500 && viewportWidth < 1280)
}

/** The arc stroke width (comp `sw`): 10 on phones, else 2.1% of the page width within 16-30 */
export function arcStrokeWidth(pageWidth: number, phone: boolean): number {
  return phone ? 10 : Math.round(Math.min(30, Math.max(16, pageWidth * 0.021)))
}

/**
 * A light runs a path once (comp `light`): a `seg`-long dash enters at the path's a-th unit and
 * leaves at its (L - a)-th. `target` is the element whose stroke dash the paths inherit (a <g>),
 * `fadeIn` is the keyframe offset where it reaches full opacity. Null without WAAPI.
 */
export function runLight(
  target: Element,
  length: number,
  seg: number,
  a: number,
  duration: number,
  fadeIn: number,
): Animation | null {
  if (typeof target.animate !== 'function' || !(length > 0)) return null
  const dash = `${seg.toFixed(0)} ${Math.ceil(length + 2 * seg)}`
  const from = seg - a
  const to = a - length
  return target.animate(
    [0, fadeIn, 0.9, 1].map((offset, i) => ({
      offset,
      strokeDasharray: dash,
      strokeDashoffset: (from + (to - from) * offset).toFixed(1),
      opacity: i % 3 ? 1 : 0,
    })),
    { duration, easing: 'cubic-bezier(.45,0,.3,1)' },
  )
}

/** The event a contact form dispatches (bubbling, from its root) when its message is sent */
export const CONTACT_SENT_EVENT = 'dx:sent'
export type ContactSentDetail = { source: 'hero' | 'closing' }
