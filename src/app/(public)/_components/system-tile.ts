/**
 * Initial tiles (a system without a logo, or whose logo failed to load) take their business line's
 * colour, as in the comp: Smart Platform --p, Solutions --btn, Game --a; any other category --btn.
 * The ink is whichever of white or charcoal contrasts more with the scheme's colour (>= 4.5:1 for
 * all three schemes).
 */
import type { CSSProperties } from 'react'
import { COLOR_SCHEME_PALETTES, type ColorScheme } from '@/lib/validations/content'

const INK = [27, 35, 41]

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

function luminance(c: number[]): number {
  const l = c.map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]
}

/** '#ffffff' or '#1B2329', whichever contrasts more with the colour */
export function inkOn(c: number[]): string {
  const lum = luminance(c)
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / (luminance(INK) + 0.05) ? '#ffffff' : '#1B2329'
}

export function systemTile(category: string | null, scheme: ColorScheme): CSSProperties {
  const pal = COLOR_SCHEME_PALETTES[scheme] ?? COLOR_SCHEME_PALETTES['dxt-default']
  if (category === 'dxt_smart_platform') return { background: 'var(--p)', color: inkOn(rgb(pal.primary)) }
  if (category === 'dxt_game') return { background: 'var(--a)', color: inkOn(rgb(pal.accent)) }
  // same mix as --btn: 62% secondary into the charcoal
  const btn = rgb(pal.secondary).map((v, i) => v * 0.62 + INK[i] * 0.38)
  return { background: 'var(--btn)', color: inkOn(btn) }
}

/** The tile's letter: the first letter or digit of the name */
export function initialOf(name: string): string {
  return ((name.match(/[\p{L}\p{N}]/u) || ['?'])[0]).toUpperCase()
}
