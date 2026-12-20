import { describe, it, expect } from 'vitest'
import { dxButton } from './dx-button'

const classes = (s: string) => s.split(/\s+/)

describe('dxButton', () => {
  it('dxPrimary (default): the DxT pill replaces the stock size, radius, type and focus ring', () => {
    const c = classes(dxButton())
    expect(c).toEqual(
      expect.arrayContaining([
        'bg-primary',
        'text-primary-foreground',
        'rounded-full',
        'h-[52px]',
        'px-[26px]',
        'text-lg',
        'font-bold',
        'focus-visible:ring-0',
        'aria-disabled:opacity-70',
        'aria-disabled:cursor-progress',
        'hover:bg-[color-mix(in_srgb,var(--p)_35%,#1b2329)]',
      ]),
    )
    // the stock classes it overrides are gone (one focus indicator, one size, one radius)
    for (const stock of ['focus-visible:ring-[3px]', 'rounded-md', 'h-11', 'px-4', 'text-sm', 'font-medium', 'hover:bg-primary/90']) {
      expect(c).not.toContain(stock)
    }
  })

  it('keeps the stock layout and outline-none (the landing draws its own outline)', () => {
    const c = classes(dxButton())
    expect(c).toEqual(expect.arrayContaining(['inline-flex', 'items-center', 'justify-center', 'whitespace-nowrap', 'outline-none']))
  })

  it('dxInverse: the white header pill, ring off', () => {
    const c = classes(dxButton({ variant: 'dxInverse' }))
    expect(c).toEqual(expect.arrayContaining(['bg-white', 'text-[#1b2329]', 'rounded-full', 'h-11', 'font-bold', 'focus-visible:ring-0']))
    expect(c).not.toContain('bg-primary')
    expect(c).not.toContain('focus-visible:ring-[3px]')
  })

  it('dxOutlineDark: the hero\'s white outline pill on the charcoal, ring off, no stock fill', () => {
    const c = classes(dxButton({ variant: 'dxOutlineDark' }))
    expect(c).toEqual(
      expect.arrayContaining([
        'bg-transparent',
        'text-white',
        'border-[1.5px]',
        'border-white/55',
        'rounded-full',
        'font-bold',
        'hover:bg-white/10',
        'focus-visible:ring-0',
      ]),
    )
    for (const stock of ['bg-primary', 'text-primary-foreground', 'hover:bg-primary/90', 'rounded-md', 'focus-visible:ring-[3px]']) {
      expect(c).not.toContain(stock)
    }
  })

  it('the hero size (52px, 18px) replaces the variant size', () => {
    for (const variant of ['dxInverse', 'dxOutlineDark'] as const) {
      const c = classes(dxButton({ variant, className: 'h-[52px] px-7 has-[>svg]:px-7 text-lg' }))
      expect(c).toEqual(expect.arrayContaining(['h-[52px]', 'px-7', 'text-lg']))
      for (const gone of ['h-11', 'px-6', 'text-base']) expect(c).not.toContain(gone)
    }
  })

  it('link: a text action on the stock link variant, ring off, aria-disabled styles kept', () => {
    const c = classes(dxButton({ variant: 'link' }))
    expect(c).toEqual(
      expect.arrayContaining(['text-foreground', 'underline-offset-4', 'hover:underline', 'focus-visible:ring-0', 'aria-disabled:opacity-70', 'aria-disabled:cursor-progress']),
    )
    expect(c).not.toContain('text-primary')
    expect(c).not.toContain('bg-primary')
  })

  it('a caller class is added last', () => {
    expect(classes(dxButton({ className: 'prs w-full' }))).toEqual(expect.arrayContaining(['prs', 'w-full']))
  })
})
