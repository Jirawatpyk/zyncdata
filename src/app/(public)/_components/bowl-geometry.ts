import { arcStrokeWidth, isPhoneLayout } from './motion'

/**
 * Closing-panel bowl geometry, ported from the comp's renderVals (LandingC.dc.html, "Closing arc").
 * Room beside the 720px content: a bowl whose legs run up past the panel's top edge (the svg is
 * 1600 tall and the panel clips it). No room: a shallow bowl under the content.
 *
 * - pageWidth: the page width without the scrollbar (the comp's measured hero width, W)
 * - viewportWidth / viewportHeight: the window (the comp's VW / vh, which pick the CSS bands)
 */
export interface BowlGeometry {
  /** Panel side padding (px) */
  padX: number
  /** Panel bottom padding (px): keeps the content clear of the bowl */
  padB: number
  /** svg viewBox width (the panel width) and height */
  viewWidth: number
  height: number
  /** path data */
  d: string
  /** stroke width */
  stroke: number
  /** Light-run widths: glow, core (comp `sweep.w1` / `sweep.w3`) and the glow's blur */
  glow: number
  core: number
  blur: number
}

export function bowlGeometry(pageWidth: number, viewportWidth: number, viewportHeight: number): BowlGeometry {
  const W = Math.max(320, Math.round(pageWidth))
  const VW = viewportWidth || W
  const phone = isPhoneLayout(VW, viewportHeight || 900)
  const sw = arcStrokeWidth(W, phone)
  // Panel width follows the .sec padding (56 / 24 below 1024 / 20 below 640)
  const secPad = VW < 640 ? 20 : VW < 1024 ? 24 : 56
  const Pw = Math.min(1328, W) - 2 * secPad
  const padX = Math.round(Math.min(56, Math.max(20, W * 0.04)))
  const cW = Math.min(720, Pw - 2 * padX)
  const ew = phone ? 10 : sw
  const leg = Math.min(64, (Pw - cW) / 2 - ew / 2 - 16)
  let d: string
  let height: number
  let padB: number
  if (leg >= ew / 2 + 12) {
    const rx = Pw / 2 - leg
    const ry = Math.min(190, Math.max(110, rx * 0.28))
    const B = 40
    const q = cW / 2 + ew / 2 + 16 // content half-width plus clearance
    const clear = ry * (1 - Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, q / rx), 2))))
    height = 1600
    const yc = height - B - ry
    d = `M${leg.toFixed(1)} 0 L${leg.toFixed(1)} ${yc.toFixed(1)} A${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 0 ${(Pw - leg).toFixed(1)} ${yc.toFixed(1)} L${(Pw - leg).toFixed(1)} 0`
    padB = Math.max(B + ew / 2 + 48, B + clear + 28)
  } else {
    const m = Math.max(16, ew / 2 + 8)
    const c = Pw - 2 * m
    const sag = Math.min(56, Math.max(32, c * 0.1))
    const B = phone ? 28 : 32
    const top = ew / 2 + 2
    const r = (c * c / 4 + sag * sag) / (2 * sag)
    height = Math.round(top + sag + ew / 2 + B)
    d = `M${m} ${top} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 0 ${(Pw - m).toFixed(1)} ${top}`
    padB = height + 20
  }
  return {
    padX,
    padB: Math.round(padB),
    viewWidth: Math.round(Pw),
    height,
    d,
    stroke: ew,
    glow: Math.round(sw * 1.7),
    core: Math.max(4, Math.round(sw * 0.45)),
    blur: phone ? 4 : 7,
  }
}
