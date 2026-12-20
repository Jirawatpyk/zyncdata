/**
 * The landing's derived colours (landing.css `.dx` tokens) worked out with the same maths the
 * browser uses: `color-mix(in srgb, a p%, b)` interpolates the sRGB channels, contrast is WCAG 2.
 * Every colour scheme the CMS offers must keep these pairs readable.
 */
import { describe, it, expect } from 'vitest'
import { COLOR_SCHEME_PALETTES, type ColorScheme } from '@/lib/validations/content'

type RGB = [number, number, number]

const CHARCOAL: RGB = [0x1b, 0x23, 0x29]
const WHITE: RGB = [255, 255, 255]

const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB

/** color-mix(in srgb, a p, b) */
const mix = (a: RGB, p: number, b: RGB): RGB => a.map((v, i) => v * p + b[i] * (1 - p)) as RGB

function luminance(c: RGB): number {
  const [r, g, b] = c.map((v) => {
    const s = v / 255
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** The tokens of one scheme, as landing.css derives them */
function tokens(scheme: ColorScheme) {
  const pal = COLOR_SCHEME_PALETTES[scheme]
  const p = rgb(pal.primary)
  const a = rgb(pal.accent)
  return {
    a,
    /* --btn: color-mix(in srgb, var(--p) 45%, #1b2329) */
    btn: mix(p, 0.45, CHARCOAL),
    /* --btn hover: color-mix(in srgb, var(--p) 35%, #1b2329) */
    btnHover: mix(p, 0.35, CHARCOAL),
    /* --fldbg: color-mix(in srgb, var(--a) 8%, #ffffff) */
    fldbg: mix(a, 0.08, WHITE),
    /* --mint: color-mix(in srgb, var(--a) 16%, #ffffff) (the Systems paper) */
    mint: mix(a, 0.16, WHITE),
    /* --spn-c: color-mix(in srgb, var(--a) 54%, #1b2329) (the spine's line) */
    spnC: mix(a, 0.54, CHARCOAL),
  }
}

const SCHEMES = Object.keys(COLOR_SCHEME_PALETTES) as ColorScheme[]

describe('landing palette contrast (all colour schemes)', () => {
  it('covers the three CMS schemes', () => {
    expect(SCHEMES).toEqual(['dxt-default', 'ocean-blue', 'midnight-purple'])
  })

  it.each(SCHEMES)('%s: white text on --btn (buttons) is at least 4.5:1, and on its hover', (scheme) => {
    const t = tokens(scheme)
    expect(contrast(WHITE, t.btn)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(WHITE, t.btnHover)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(SCHEMES)('%s: --btn (focus outline, field border, button edge) on a field (--fldbg) is at least 3:1', (scheme) => {
    const t = tokens(scheme)
    expect(contrast(t.btn, t.fldbg)).toBeGreaterThanOrEqual(3)
    expect(contrast(t.btn, WHITE)).toBeGreaterThanOrEqual(3)
  })

  it.each(SCHEMES)('%s: the monogram letter (--a) on the charcoal plate (#1b2329) is at least 4.5:1', (scheme) => {
    expect(contrast(tokens(scheme).a, CHARCOAL)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(SCHEMES)('%s: the monogram letter (--a) on the hub plate (#26323a) is at least 4.5:1', (scheme) => {
    expect(contrast(tokens(scheme).a, rgb('#26323a'))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(SCHEMES)('%s: the skip link (charcoal #1b2329 on white, fixed in every scheme) is at least 4.5:1', (scheme) => {
    // layout.tsx: focus:bg-white focus:text-[#1b2329], so no scheme colour can lower it
    expect(COLOR_SCHEME_PALETTES[scheme]).toBeDefined()
    expect(contrast(CHARCOAL, WHITE)).toBeGreaterThanOrEqual(4.5)
  })

  it.each(SCHEMES)(
    '%s: the spine (--spn-c) reads (>= 3:1) on both the mint Systems paper and the charcoal Contact band, so it crosses the seam as one line',
    (scheme) => {
      const t = tokens(scheme)
      expect(contrast(t.spnC, t.mint)).toBeGreaterThanOrEqual(3)
      expect(contrast(t.spnC, CHARCOAL)).toBeGreaterThanOrEqual(3)
    },
  )

  it.each(SCHEMES)('%s: the Contact band\'s secondary ink (#c9d6da) on the charcoal is at least 4.5:1', (scheme) => {
    expect(COLOR_SCHEME_PALETTES[scheme]).toBeDefined()
    expect(contrast(rgb('#c9d6da'), CHARCOAL)).toBeGreaterThanOrEqual(4.5)
  })

  it('dxt-default: --btn is the deep teal #2c6676 (no indigo)', () => {
    const btn = tokens('dxt-default').btn
    ;[0x2c, 0x66, 0x76].forEach((v, i) => expect(Math.abs(btn[i] - v)).toBeLessThanOrEqual(1))
  })
})
