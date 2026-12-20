/**
 * The hero hub's geometry (PREMIUM-PLAN §1.1-1.2): which systems show, where each node sits in
 * every band, and the beams from node to core. Pure, so it is server-rendered complete (no
 * measuring, nothing moves at hydration) and unit-tested.
 *
 * Three geometries, picked by CSS per band:
 * - ring (>= 1024): the core in the middle of a square box, nodes on a circle r = 41% of the box,
 *   from -90deg (top), evenly spaced;
 * - tablet fan (768-1023) and phone fan (< 768): a half hub. The core sits at the bottom centre of
 *   a 5:3 box, nodes on an arc R = 42% of the box width, from 192deg to 348deg (screen angles, y
 *   down: 270deg is straight up). A small fan spans min(156deg, (K - 1) * 30deg) around 270deg.
 *
 * Positions are percentages of the box (x of its width, y of its height); the beams use the same
 * numbers in the SVG viewBoxes (ring 400 x 400, fan 500 x 300), so beams and nodes always meet.
 */
import type { ShownStatus } from './system-status'

/** Ring radius, % of the (square) box */
export const RING_R = 41
/** Fan radius, % of the box width */
export const FAN_R = 42
/** Fan box: width / height */
export const FAN_ASPECT = 5 / 3
/** Fan angles (deg, screen coordinates: 270 points up) */
export const FAN_FROM = 192
export const FAN_TO = 348
/** Largest angle between two neighbours of a small fan */
export const FAN_STEP_MAX = 30
/** The fan's core: bottom centre, its centre at 82% of the box height */
export const FAN_CORE_Y = 82
/** Slots per band, the "+N" node included */
export const CAP_WIDE = 12
export const CAP_TABLET = 12
export const CAP_PHONE = 8
/** SVG viewBoxes */
export const RING_VIEW = 400
export const FAN_VIEW_W = 500
export const FAN_VIEW_H = 300

/** A point in % of its box */
export interface HubPoint {
  x: number
  y: number
}

export interface HubNode<T> {
  system: T
  /** Position in the priority order (the slot on the ring and the tablet fan) */
  index: number
  ring: HubPoint
  tablet: HubPoint
  /** Null when the node is hidden on phones (its slot goes to the "+N" node) */
  phone: HubPoint | null
  hideOnPhone: boolean
  /** Beam paths, node -> core */
  beam: { ring: string; tablet: string; phone: string | null }
}

export interface HubMore {
  /** The N of "+N": systems not shown in that band */
  count: number
}

export interface HubLayout<T> {
  /** The nodes rendered (the wide set), in priority order */
  nodes: HubNode<T>[]
  /** The "+N" node at >= 768 (ring and tablet fan), or null */
  moreWide: (HubMore & { ring: HubPoint; tablet: HubPoint }) | null
  /** The "+N" node below 768, or null */
  morePhone: (HubMore & { phone: HubPoint }) | null
  /** Slots on the ring / tablet fan and on the phone fan (the "+N" node included) */
  slotsWide: number
  slotsPhone: number
  core: { ring: HubPoint; fan: HubPoint }
}

const RANK: Record<string, number> = { online: 0, null: 1, offline: 2, coming_soon: 3 }
const rankOf = (s: ShownStatus) => RANK[String(s)] ?? 1

/** Online first, then status unknown, offline, coming soon; ties keep the display order */
export function hubOrder<T extends { status: ShownStatus }>(systems: readonly T[]): T[] {
  return systems
    .map((s, i) => ({ s, i }))
    .sort((a, b) => rankOf(a.s.status) - rankOf(b.s.status) || a.i - b.i)
    .map((e) => e.s)
}

const r3 = (v: number) => Math.round(v * 1000) / 1000
const rad = (deg: number) => (deg * Math.PI) / 180

/** Slot i of K on the ring */
export function ringPoint(i: number, K: number): HubPoint {
  const a = rad(-90 + (360 / Math.max(1, K)) * i)
  return { x: r3(50 + RING_R * Math.cos(a)), y: r3(50 + RING_R * Math.sin(a)) }
}

/** The angle (deg) of slot i of K on a fan */
export function fanAngle(i: number, K: number): number {
  if (K <= 1) return 270
  const span = Math.min(FAN_TO - FAN_FROM, (K - 1) * FAN_STEP_MAX)
  return 270 - span / 2 + (span / (K - 1)) * i
}

/** Slot i of K on a fan, in % of the fan box (x of its width, y of its height) */
export function fanPoint(i: number, K: number): HubPoint {
  const a = rad(fanAngle(i, K))
  return { x: r3(50 + FAN_R * Math.cos(a)), y: r3(FAN_CORE_Y + FAN_R * FAN_ASPECT * Math.sin(a)) }
}

const num = (v: number) => String(r3(v))
/** A straight beam from p to q (viewBox units) */
const line = (p: [number, number], q: [number, number]) =>
  `M${num(p[0])} ${num(p[1])}L${num(q[0])} ${num(q[1])}`

/** Ring beam: node -> core, in the 400 x 400 viewBox */
export function ringBeam(p: HubPoint): string {
  const k = RING_VIEW / 100
  return line([p.x * k, p.y * k], [50 * k, 50 * k])
}

/** Fan beam: node -> core, in the 500 x 300 viewBox */
export function fanBeam(p: HubPoint): string {
  const kx = FAN_VIEW_W / 100
  const ky = FAN_VIEW_H / 100
  return line([p.x * kx, p.y * ky], [50 * kx, FAN_CORE_Y * ky])
}

/**
 * A beam's light path: the straight beam `d` (node -> core, viewBox units) trimmed to run from the
 * node plate's edge (`rNode` from the node's centre) to the core's rim (`rCore` from its centre), so
 * the travelling light is visible for its whole run instead of ending under the core disc. The radii
 * are in the same viewBox units (they depend on the rendered box width, so the caller measures).
 * Returns `d` unchanged when it is not a straight beam or the trimmed run would be empty.
 */
export function trimBeam(d: string, rNode: number, rCore: number): string {
  const v = /^M(-?[\d.]+) (-?[\d.]+)L(-?[\d.]+) (-?[\d.]+)$/.exec(d)?.slice(1).map(Number)
  if (!v || v.some((x) => !Number.isFinite(x)) || !(rNode >= 0) || !(rCore >= 0)) return d
  const [x0, y0, x1, y1] = v
  const len = Math.hypot(x1 - x0, y1 - y0)
  if (len <= rNode + rCore) return d
  const ux = (x1 - x0) / len
  const uy = (y1 - y0) / len
  return line([x0 + ux * rNode, y0 + uy * rNode], [x1 - ux * rCore, y1 - uy * rCore])
}

/**
 * The hub for these systems (any order; the layout sorts them by priority).
 * - A band with cap K and more than K systems shows K - 1 nodes and a "+N" node (N = count - (K - 1)).
 * - Wide (ring, tablet fan): K = 12. Phone: K = 8; nodes past the phone's 7 are hidden there.
 * - No systems: no nodes (the hero then renders no hub at all).
 */
export function hubLayout<T extends { status: ShownStatus }>(systems: readonly T[]): HubLayout<T> {
  const order = hubOrder(systems)
  const n = order.length
  const slotsWide = Math.min(n, CAP_WIDE)
  const slotsPhone = Math.min(n, CAP_PHONE)
  const shownWide = n > CAP_WIDE ? CAP_WIDE - 1 : n
  const shownPhone = n > CAP_PHONE ? CAP_PHONE - 1 : n

  const nodes: HubNode<T>[] = order.slice(0, shownWide).map((system, i) => {
    const ring = ringPoint(i, slotsWide)
    const tablet = fanPoint(i, Math.min(n, CAP_TABLET))
    const hideOnPhone = i >= shownPhone
    const phone = hideOnPhone ? null : fanPoint(i, slotsPhone)
    return {
      system,
      index: i,
      ring,
      tablet,
      phone,
      hideOnPhone,
      beam: { ring: ringBeam(ring), tablet: fanBeam(tablet), phone: phone ? fanBeam(phone) : null },
    }
  })

  return {
    nodes,
    moreWide:
      n > CAP_WIDE
        ? {
            count: n - (CAP_WIDE - 1),
            ring: ringPoint(CAP_WIDE - 1, slotsWide),
            tablet: fanPoint(CAP_TABLET - 1, CAP_TABLET),
          }
        : null,
    morePhone:
      n > CAP_PHONE
        ? { count: n - (CAP_PHONE - 1), phone: fanPoint(CAP_PHONE - 1, slotsPhone) }
        : null,
    slotsWide,
    slotsPhone,
    core: { ring: { x: 50, y: 50 }, fan: { x: 50, y: FAN_CORE_Y } },
  }
}

/** Roving focus over n items in a row (arrows wrap; Home, End); null for any other key */
export function rovingTarget(key: string, i: number, n: number): number | null {
  if (n <= 0) return null
  if (key === 'ArrowRight' || key === 'ArrowDown') return (i + 1) % n
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (i - 1 + n) % n
  if (key === 'Home') return 0
  if (key === 'End') return n - 1
  return null
}
