/**
 * landing.css contracts the components rely on (read as text: jsdom does not apply the stylesheet).
 * SHOWCASE-PLAN "Revise 2": the dark Contact band with the large DxT node, and the phone rule (no
 * spine line below 768px, the 20px page padding back, the nodes kept as markers).
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'

const css = readFileSync(path.join(process.cwd(), 'src/app/(public)/landing.css'), 'utf8')

/** The body of the first top-level rule or at-rule whose prelude is exactly `prelude` */
function block(prelude: string, from = 0): string {
  const at = css.indexOf(`\n${prelude} {`, from)
  if (at < 0) throw new Error(`no block: ${prelude}`)
  let i = css.indexOf('{', at) + 1
  const start = i
  for (let depth = 1; depth > 0; i++) {
    if (css[i] === '{') depth++
    else if (css[i] === '}') depth--
  }
  return css.slice(start, i - 1)
}

/** Every top-level block with this prelude, joined */
function blocks(prelude: string): string {
  const out: string[] = []
  for (let at = css.indexOf(`\n${prelude} {`); at >= 0; at = css.indexOf(`\n${prelude} {`, at + 1)) {
    out.push(block(prelude, at))
  }
  return out.join('\n')
}

describe('landing.css: the Contact band', () => {
  it('is a dark charcoal band (the hero and header family) with white heading and light secondary ink', () => {
    const sec = block('.dx .csec')
    expect(sec).toMatch(/background: #1b2329;/)
    expect(sec).toMatch(/color: #ffffff;/)
    expect(block('.dx .ch')).toMatch(/color: #ffffff;/)
    expect(block('.dx .clead')).toMatch(/color: #c9d6da;/)
    expect(block('.dx .cmail')).toMatch(/color: #c9d6da;/)
    expect(block('.dx .cmail a')).toMatch(/color: #ffffff;/)
    // the notes under the card: light ink, white links
    expect(block('.dx .fnote')).toMatch(/color: #c9d6da;/)
    expect(block('.dx .fnl')).toMatch(/color: #ffffff;/)
  })

  it('its DxT node is the hero core at a substantial size: 112px where the gutter allows, the core recipe', () => {
    expect(block('.dx #contact')).toMatch(/--spn-end: min\(112px, calc\(2 \* var\(--spn-x\) - 32px\)\);/)
    const disc = block('.dx .spn-end::after')
    expect(disc).toMatch(/background: #1b2329;/)
    expect(disc).toMatch(/inset 0 0 0 1\.5px color-mix\(in srgb, var\(--a\) 45%, transparent\)/)
    expect(block('.dx .spn-end .wm')).toMatch(/width: 54%;/)
  })

  it('on the tablet gutter (768-1023) the DxT node is 64px: the spine 48px in, the content 88px in', () => {
    const tablet = blocks('@media (max-width: 1023px)')
    expect(tablet).toMatch(/\.dx :is\(\.sys, \.csec\) \{\s*--spn-x: 48px;\s*--spn-g: 40px;/)
    // no fixed tablet size: the base min(112px, 2 * 48px - 32px) = 64px, its right edge (80px) 8px
    // clear of the content edge (48 + 40)
    expect(tablet).not.toMatch(/--spn-end:/)
  })

  it('after a send the slot settles with a white layer behind the card: the form card shrinks into the sent card', () => {
    // nothing keeps the form's height any more (ContactForm settles the slot with one WAAPI animation)
    expect(css).not.toMatch(/\.fslot-sent/)
    expect(block('.dx .fslot-settle')).toMatch(/position: relative;\s*isolation: isolate;/)
    const layer = block('.dx .fslot-settle::before')
    // behind the card, the card's white, radius and shadow, its height driven by the slot's
    expect(layer).toMatch(/z-index: -1;/)
    expect(layer).toMatch(/height: calc\(var\(--sk, 1\) \* 100% \+ var\(--sc, 0px\)\);/)
    expect(layer).toMatch(/background: #ffffff;/)
    expect(layer).toMatch(/border-radius: 32px;/)
    expect(layer).toMatch(/max-width: 680px;/)
    const cardShadow = blocks('.dx .sc-c').match(/box-shadow: ([^;]+);/)![1]
    expect(layer).toContain(`box-shadow: ${cardShadow};`)
    // the card's own shadow waits while the layer carries it (no shadow on the white below the card)
    expect(block('.dx .fslot-settle > .sc-c')).toMatch(/box-shadow: none;/)
    // from 1024 the layer is the card's 640px
    expect(blocks('@media (min-width: 1024px)')).toMatch(/\.dx \.fslot-settle::before \{\s*max-width: 640px;/)
  })

  it('the sent card never fades its white over the charcoal: only its place settles, its words fade in', () => {
    expect(block('.dx .sc-c')).toMatch(/animation: dx-sent /)
    const settle = block('@keyframes dx-sent')
    expect(settle).toMatch(/transform:/)
    expect(settle).not.toMatch(/opacity/)
    expect(block('.dx .sc-c > :not(.ckm)')).toMatch(/animation: dx-in /)
  })

  it('the spine line is one colour legible on both sides of the seam (palette-contrast.test.ts checks it)', () => {
    expect(block('.dx :is(.sys, .csec)')).toMatch(/--spn-c: color-mix\(in srgb, var\(--a\) 54%, #1b2329\);/)
    expect(block('.dx #contact > .spn')).toMatch(/background: var\(--spn-c\);/)
  })
})

describe('landing.css: phones (below 768px)', () => {
  const phone = blocks('@media (max-width: 767px)')

  it('hides the spine line, its head, the send light and the seam stub entirely', () => {
    expect(phone).toMatch(
      /\.dx :is\(\.sys, \.csec\) > :is\(\.spn, \.spn-h\),\s*\.dx \.spn-light,\s*\.dx #systems::before \{\s*display: none;/,
    )
  })

  it('restores the 20px page padding on both sides of Systems and Contact (full-width cards)', () => {
    expect(phone).toMatch(/\.dx :is\(\.sys, \.csec\) \{\s*--spn-pl: 20px;\s*--spn-pr: 20px;/)
    expect(block('.dx .sec:is(.swrap, .cwrap)')).toMatch(/padding-left: var\(--spn-pl\) !important;/)
  })

  it('keeps each line node as an inline marker before its heading, and the DxT node at the content edge', () => {
    expect(phone).toMatch(/\.dx \.rhead > \.spn-n \{\s*left: 0;/)
    expect(phone).toMatch(/\.dx \.rhead > \.rhd \{\s*padding-left: calc\(var\(--spn-nd\) \+ 12px\);/)
    expect(phone).toMatch(/\.dx #contact > \.spn-end \{\s*left: var\(--spn-pl\);/)
    // never display:none on the nodes: spine-motion's observer must still light them
    expect(phone).not.toMatch(/\.spn-n[^{]*\{\s*display: none/)
  })

  it('short landscape screens (768+ wide or not) keep the spine: the phone rule is width-only', () => {
    expect(css).not.toMatch(/@media \(max-width: 767px\), \(max-height: 499px\)[^{]*\{[^}]*display: none/)
  })
})

describe('landing.css: the Systems online pulse', () => {
  it('is a ring in the spine colour, drawn at full size (27px, 2px stroke) and scaled up from the dot', () => {
    const ring = block('.dx .pdot::after')
    expect(ring).toMatch(/inset: -9px;/)
    expect(ring).toMatch(/border: 2px solid var\(--spn-c\);/)
    expect(block('@keyframes dx-pz')).toMatch(/transform: scale\(0\.34\);/)
  })

  it('at its full size the ring stops at least 2px short of the status label (the status line gap)', () => {
    // the ring's box reaches |inset| past the dot (its last keyframe is scale 1); the label starts
    // the status line's gap after the dot (featured and compact cards share .pst)
    const reach = -Number(block('.dx .pdot::after').match(/inset: (-?\d+(?:\.\d+)?)px;/)![1])
    const gap = Number(block('.dx .pst').match(/gap: (\d+(?:\.\d+)?)px;/)![1])
    expect(gap - reach).toBeGreaterThanOrEqual(2)
    // the grow ends at the ring's drawn size (scale 1): dx-pz has a start keyframe only
    expect(block('@keyframes dx-pz')).not.toMatch(/\bto\b/)
  })

  it('grows on the ease-out while its ink holds on a separate linear track, once', () => {
    const fade = block('@keyframes dx-pz-o')
    expect(fade).toMatch(/40% \{\s*opacity: 0\.6;/)
    expect(css).toMatch(
      /animation:\s*dx-pz 0\.9s cubic-bezier\(0\.16, 1, 0\.3, 1\) 1 both,\s*dx-pz-o 0\.9s linear 1 both;/,
    )
    // reduced motion and .rm: never
    expect(block('.dx.rm .pdot::after')).toMatch(/animation: none !important;/)
  })
})

describe('landing.css: spine branches (768+)', () => {
  const at = css.indexOf('/* Branches (768+, where the spine is drawn)')
  const mq = block('@media (min-width: 768px)', at)

  it('turns each line divider into a branch off the spine, with the node on the junction', () => {
    expect(at).toBeGreaterThan(0)
    expect(mq).toMatch(/\.dx \.row \{\s*border-top-color: transparent;/)
    expect(mq).toMatch(/\.dx \.rhead::before \{[^}]*top: calc\(0px - var\(--row-pt\) - 1px\);[^}]*left: calc\(0px - var\(--spn-g\)\);[^}]*right: 0;/)
    expect(mq).toMatch(/\.dx \.rhead > \.spn-n \{\s*top: calc\(0px - var\(--row-pt\) - 0\.5px - var\(--spn-nd\) \/ 2\);/)
    // the divider position comes from the row's own padding token at every width
    expect(block('.dx .row')).toMatch(/--row-pt: 40px;[\s\S]*padding: var\(--row-pt\) 0;/)
  })

  it('holds the branch undrawn while its node is dark, then draws it once (no infinite motion)', () => {
    expect(mq).toMatch(/\.dx \.rhead:has\(> \.spn-n\.off\)::before \{\s*transform: scaleX\(0\);/)
    expect(mq).toMatch(/transform-origin: left center;/)
    expect(mq).toMatch(/transition: transform 0\.7s cubic-bezier\(0\.16, 1, 0\.3, 1\) 0\.12s;/)
    expect(mq).toMatch(/\.dx \.spn-q \.rhead::before \{\s*transition: none;/)
    expect(mq).not.toMatch(/infinite/)
  })

  it('draws the branch at once with reduced motion or .rm, and never on phones', () => {
    expect(block('@media (min-width: 768px) and (prefers-reduced-motion: reduce)')).toMatch(/\.dx \.rhead::before \{\s*transition: none;/)
    expect(block('.dx.rm .rhead::before')).toMatch(/transition: none;/)
    // the phone block keeps the inline node and adds no branch
    const phone = block('@media (max-width: 767px)', css.indexOf('/* Phones (below 768): no spine line or head'))
    expect(phone).not.toMatch(/rhead::before/)
  })
})
