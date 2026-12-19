/**
 * Hero arc geometry, ported from the comp's renderVals (LandingC.dc.html). Pure: no DOM.
 *
 * Bands follow the window (as the CSS media queries do): phones (< 768, or a short landscape
 * window below 1280) get a shallow crown arc above the text with small non-interactive dots;
 * 768+ an arch that frames the text with nodes as buttons. The geometry itself uses the measured
 * hero width. Node size and spacing follow the system count, so 0, 1, 15 and 50 all fit.
 *
 * The hero's padding-top / min-height are the CSS twins of `padTop` / `minHeight` (landing.css,
 * `.hin`), so the server render lays the text out exactly where the island expects it. The arc and
 * the node centres have CSS twins too (`.arcl`: --R, --A, --sw, --E, --span): the page draws them
 * at any width before JS, and these numbers must stay equal to them (labels and the sweep use them).
 */
import type { CSSProperties } from 'react'
import { arcStrokeWidth, isPhoneLayout } from './motion'
import type { ShownStatus } from './system-status'

export interface ArcFrame {
  /** Measured hero width (px) */
  width: number
  /** Measured hero height (px); the legs run to its bottom edge */
  height: number
  /** Window size: the layout bands follow it */
  viewportWidth: number
  viewportHeight: number
}

export interface ArcNode {
  /** Centre on the arc (px, hero coordinates) */
  x: number
  y: number
  /** Place on the path, 0..1 (sweep pings) */
  f: number
  /** Settle delay: when the drawing line reaches the node (ms) */
  delay: number
  /** Settle offset (px): nodes drift in from the text */
  dx: number
  dy: number
  /** Face diameter (px) */
  size: number
  /** Halo diameter (px), online nodes only */
  halo: number
}

export interface ArcLayout {
  phone: boolean
  width: number
  stroke: number
  radius: number
  apex: number
  cx: number
  cy: number
  /** Path (SVG d) and its length (the sweep) */
  d: string
  length: number
  /** Straight feet below the arch's centre line (phones: a stroke; the CSS twin is --E) */
  legs: number
  /** Top padding of the hero content (clears the arch) and its min height */
  padTop: number
  minHeight: number
  /** Sweep light widths and glow */
  sweep: { glow: number; core: number; blur: number }
  /** Arc length between neighbouring nodes */
  step: number
  /** Node scale 0.2..1 (shrinks with crowding) */
  k: number
  /** Past 30 systems, or once nodes shrink: name labels only on hover/focus */
  many: boolean
  /** Hit area (px) */
  hit: number
  /** Plain dots (phones, or too crowded for 24px targets): no buttons, no toolbar */
  dots: boolean
  nodes: ArcNode[]
}

/** y(u) of a cubic bezier with control values a, b (0 and 1 at the ends) */
const bz = (a: number, b: number, u: number) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u

/**
 * Time share at which cubic-bezier(x1, 0, x2, 1) reaches progress p, by n bisection steps
 * (comp `at`: sweep pings use 16, node settle delays 18).
 */
export function timeAt(p: number, x1: number, x2: number, n: number): number {
  let lo = 0
  let hi = 1
  for (let j = 0; j < n; j++) {
    const m = (lo + hi) / 2
    if (bz(0, 1, m) < p) lo = m
    else hi = m
  }
  return bz(x1, x2, lo)
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/** When the .arc draw (cubic-bezier(.6,0,.2,1), 100ms delay, 1200ms; keep in step with landing.css) passes f */
export function drawAt(f: number): number {
  return Math.round(100 + 1200 * timeAt(f, 0.6, 0.2, 18))
}

const BASE_PHONE: Record<string, number> = { online: 18, offline: 14, unknown: 12, coming_soon: 9 }
const BASE_WIDE: Record<string, number> = { online: 34, offline: 26, unknown: 22, coming_soon: 14 }
const key = (s: ShownStatus) => s ?? 'unknown'

export function arcLayout(frame: ArcFrame, statuses: readonly ShownStatus[]): ArcLayout {
  const W = Math.max(320, Math.round(frame.width || 1440))
  const VW = frame.viewportWidth || W
  const phone = isPhoneLayout(VW, frame.viewportHeight || 900)
  const N = statuses.length
  let R: number, A: number, sw: number, span: number, d: string, length: number, padTop: number, minHeight: number
  let legs: number
  let frac: (phi: number) => number
  const cx = W / 2
  if (phone) {
    const m = 16
    const c = W - 2 * m
    const sag = Math.min(60, Math.max(40, c * 0.11))
    R = (c * c) / 4 / (2 * sag) + sag / 2
    A = 46
    sw = arcStrokeWidth(W, true)
    span = Math.asin((c / 2 - 14) / R)
    const y = (A + sag).toFixed(1)
    d = `M${m} ${y} A${R.toFixed(1)} ${R.toFixed(1)} 0 0 1 ${W - m} ${y}`
    const h0 = Math.asin(c / 2 / R)
    length = 2 * R * h0
    frac = (phi) => (phi + h0) / (2 * h0)
    padTop = A + sag + 10
    minHeight = 0
    legs = sw
  } else {
    sw = arcStrokeWidth(W, false)
    // below 1280 the legs sit half a stroke in, so the whole stroke shows
    R = Math.min(680, VW >= 1280 ? W * 0.46 : W * 0.5 - sw / 2)
    A = VW >= 1280 ? 48 : VW >= 1024 ? 72 : 64
    // 1280+: the H1 (max-width 760, half 380) starts just under the arch where it crosses
    // x = cx +/- 380, plus half the stroke and a 14px gap (keeps the hero form above 760 at 1440x900)
    const hw = Math.min(380, W / 2 - 24)
    const shoulder = R - Math.sqrt(Math.max(0, R * R - hw * hw))
    span = (70 * Math.PI) / 180
    const cy = A + R
    // straight feet so a taller hero never shows loose ends
    const E = Math.max(0, (frame.height || 0) - cy) + sw
    const l = (cx - R).toFixed(1)
    const r = (cx + R).toFixed(1)
    d = `M${l} ${(cy + E).toFixed(1)} L${l} ${cy.toFixed(1)} A${R.toFixed(1)} ${R.toFixed(1)} 0 0 1 ${r} ${cy.toFixed(1)} L${r} ${(cy + E).toFixed(1)}`
    length = Math.PI * R + 2 * E
    legs = E
    frac = (phi) => (E + R * (phi + Math.PI / 2)) / length
    // +34: the H1's top line clears the arch's shoulders
    padTop = VW >= 1280 ? A + shoulder + sw / 2 + 14 : A + R * (VW >= 1024 ? 0.25 : 0.3) + 34
    minHeight = A + R * 0.92
  }
  const cy = A + R

  // Every system stays on the one arc. Node size follows the spacing, so 50 systems shrink
  // instead of overlapping; hit areas never exceed the step. One system sits at the apex.
  const step = N > 1 ? (2 * span * R) / (N - 1) : Infinity
  const k = Math.max(0.2, Math.min(1, phone ? (step - 2) / 18 : (step - 8) / 34))
  const many = N > 30 || k < 1
  const hit = Math.round(Math.min(44, Math.max(16, step - 2)))
  const dots = phone || hit < 24
  const BASE = phone ? BASE_PHONE : BASE_WIDE

  const nodes = statuses.map((status, i) => {
    const phi = N > 1 ? -span + (2 * span * i) / (N - 1) : 0
    const x = cx + R * Math.sin(phi)
    const y = cy - R * Math.cos(phi)
    const f = clamp01(frac(phi))
    return {
      x,
      y,
      f,
      delay: drawAt(f),
      dx: Math.round((cx - x) * 0.3),
      dy: Math.round((padTop + 120 - y) * 0.3),
      size: Math.max(phone ? 3 : 5, Math.round(BASE[key(status)] * k)),
      halo: Math.round((phone ? 28 : 50) * k),
    }
  })

  return {
    phone,
    width: W,
    stroke: sw,
    radius: R,
    apex: A,
    cx,
    cy,
    d,
    length,
    legs,
    padTop,
    minHeight,
    sweep: { glow: Math.round(sw * 1.7), core: Math.max(4, Math.round(sw * 0.45)), blur: phone ? 4 : 7 },
    step,
    k,
    many,
    hit,
    dots,
    nodes,
  }
}

/** A node's face: online solid white disc, offline diamond-struck dark disc, unknown dashed ring, coming soon faint ring */
export function nodeFace(status: ShownStatus, size: number, layout: Pick<ArcLayout, 'phone' | 'k' | 'dots'>): CSSProperties {
  const { phone, k, dots } = layout
  const bw = (v: number) => Math.max(1.5, Math.round(v * Math.max(k, 0.5) * 2) / 2)
  const box: CSSProperties = { width: size, height: size }
  if (dots) box.margin = `${-size / 2}px 0 0 ${-size / 2}px`
  if (status === 'online') return { ...box, background: '#ffffff', border: `${bw(phone ? 3 : 4)}px solid #1B2329` }
  if (status === 'offline')
    return {
      ...box,
      background: 'linear-gradient(135deg, transparent 40%, #ffffff 40% 60%, transparent 60%) #1B2329',
      border: `${bw(phone ? 2 : 3)}px solid #ffffff`,
    }
  if (status === null) return { ...box, background: '#1B2329', border: `${bw(phone ? 1.5 : 2.5)}px dashed #ffffff` }
  return { ...box, background: '#1B2329', border: `${bw(phone ? 1.5 : 2)}px solid color-mix(in srgb, #ffffff 70%, #1B2329)` }
}

export interface LabelInput {
  /** Visible label text: the name, plus ', <status>' unless online */
  tip: string
  /** One-line description (shown on hover/focus at 768+) */
  desc: string
  /** Hovered, focused or pinned */
  hot: boolean
  status: ShownStatus
}

export interface LabelLayout {
  visible: boolean
  showDesc: boolean
  /** Opens above the node (else below) */
  up: boolean
  style: CSSProperties
}

/**
 * Where a node's label sits (comp `nodes` map): above the node unless there is no room, kept
 * inside the hero's width; a description label takes the pointer only where it covers no other
 * node's hit area. Phones: no always-on label that would open below to within 12px of the H1.
 */
export function labelLayout(layout: ArcLayout, i: number, input: LabelInput): LabelLayout {
  const { phone, width: W, hit, many, padTop, nodes } = layout
  const { x: px, y: py, size } = nodes[i]
  const { tip, desc, hot, status } = input
  const on = status === 'online'
  const off = status === 'offline'
  const showDesc = !phone && hot && !!desc
  const dw = showDesc ? Math.min(240, desc.length * 7.6) : 0
  const half = Math.max(tip.length * 8.6, dw) / 2 + 19
  const shift = Math.min(Math.max(px, half), W - half) - px
  const gap = Math.round(Math.max(size / 2 + (phone ? 7 : 13), hot && !phone ? hit / 2 + 10 : 0))
  const tipH = (phone ? 28 : 30) + (showDesc ? 2 + 20 * Math.ceil((desc.length * 7.6) / 240) : 0)
  const up = py - gap - tipH > 8
  const lw = Math.max(tip.length * 8.6, dw) + 28
  const lx = px + shift - lw / 2
  const ly0 = up ? py - gap - tipH - 8 : py + gap
  const ly1 = up ? py - gap : py + gap + tipH + 8
  const grab =
    showDesc &&
    nodes.every(
      (q, j) => j === i || q.x + hit / 2 <= lx || q.x - hit / 2 >= lx + lw || q.y + hit / 2 <= ly0 || q.y - hit / 2 >= ly1,
    )
  const visible = phone
    ? (on || off) && !many && (up || padTop - (py + gap + tipH) >= 12)
    : hot || ((on || off) && !many)
  const style: CSSProperties = {
    [up ? 'bottom' : 'top']: gap,
    borderRadius: showDesc ? 16 : 999,
    padding: phone ? '4px 10px' : showDesc ? '8px 14px 10px' : '5px 12px',
    transform: `translateX(calc(-50% + ${shift.toFixed(0)}px))`,
  }
  if (showDesc) style.textAlign = 'left'
  if (grab) style.pointerEvents = 'auto'
  return { visible, showDesc, up, style }
}

/** Index of the arc's initial tab stop: the first online system, else the first */
export function firstStop(statuses: readonly ShownStatus[]): number {
  return Math.max(0, statuses.indexOf('online'))
}

/** Arrow keys, Home and End move between systems (wrapping); null for any other key */
export function rovingTarget(key: string, i: number, n: number): number | null {
  if (n <= 0) return null
  if (key === 'ArrowRight' || key === 'ArrowDown') return (i + 1) % n
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (i - 1 + n) % n
  if (key === 'Home') return 0
  if (key === 'End') return n - 1
  return null
}
