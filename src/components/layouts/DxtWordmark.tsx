import type { SVGProps } from 'react'

/**
 * DxT wordmark: the brand board's DxT logo traced as strokes (open, medium-weight letters,
 * the x in the theme's primary colour). Sized and coloured (white D and T via currentColor, so
 * forced colors can repaint them) by the landing CSS class `.wm`.
 * Decorative by default; pass `role="img"` + `aria-label` to make it the accessible name.
 */
export default function DxtWordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      className="wm"
      viewBox="0 0 915 362"
      fill="none"
      strokeWidth={60}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M40 33H135C225 33 285 90 285 179C285 268 225 325 135 325H40Z" style={{ stroke: 'currentColor' }} />
      <path d="M394 139 545 325M545 139 394 325" strokeWidth={58} style={{ stroke: 'var(--p)' }} />
      <path d="M628 34H877M751 34V325" style={{ stroke: 'currentColor' }} />
    </svg>
  )
}
