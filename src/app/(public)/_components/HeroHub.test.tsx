import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, within } from '@testing-library/react'
import { heroContentSchema, systemsContentSchema } from '@/lib/validations/content'
import type { ShownStatus } from './system-status'
import HeroHub, { type HubSystem } from './HeroHub'

// Capture what each client island receives (HubTip still renders its link, like the real one)
const island: Record<string, Record<string, unknown>[]> = { tip: [], nav: [], lights: [] }
vi.mock('./HubTip', () => ({
  default: (
    props: { link: Record<string, unknown>; children: React.ReactNode } & Record<string, unknown>,
  ) => {
    island.tip.push(props)
    return <a {...(props.link as React.ComponentProps<'a'>)}>{props.children}</a>
  },
}))
vi.mock('./HubNav', () => ({
  default: (props: Record<string, unknown>) => {
    island.nav.push(props)
    return null
  },
}))
vi.mock('./HubLights', () => ({
  default: (props: Record<string, unknown>) => {
    island.lights.push(props)
    return <div className="hub-fx" />
  },
}))

const hero = heroContentSchema.parse({ title: 'DxT', subtitle: 'Access', description: 'Live.' })
const status = systemsContentSchema.parse({ heading: 'Systems', subtitle: 'x' }).status
const copy = {
  label: hero.arc.label,
  focusText: hero.arc.focusText,
  more: hero.hub.more,
  moreAria: hero.hub.moreAria,
  status,
}

const sys = (i: number, s: ShownStatus, over: Partial<HubSystem> = {}): HubSystem => ({
  id: `id-${i}`,
  name: `Sys ${i}`,
  status: s,
  description: `Description ${i}`,
  lastCheckedAt: '2026-12-19T11:59:00Z',
  logo: i % 2 ? `https://cdn.example.test/logo-${i}.png` : null,
  ...over,
})

/** Production today: 8 online, 4 offline, in display order */
const PROD: HubSystem[] = [
  'online',
  'online',
  'offline',
  'online',
  'online',
  'offline',
  'online',
  'online',
  'offline',
  'offline',
  'online',
  'online',
].map((s, i) => sys(i, s as ShownStatus))

const renderHub = (systems: HubSystem[]) => render(<HeroHub systems={systems} copy={copy} />)

beforeEach(() => {
  island.tip.length = 0
  island.nav.length = 0
  island.lights.length = 0
})

describe('HeroHub', () => {
  it('no systems: renders nothing (no lone core, no toolbar)', () => {
    const { container } = renderHub([])
    expect(container.innerHTML).toBe('')
  })

  it('production: one toolbar of 12 node links to their cards, online first, named "name, status"', () => {
    const { container } = renderHub(PROD)
    const bar = within(container).getByRole('toolbar', { name: hero.arc.label })
    const nodes = Array.from(bar.querySelectorAll<HTMLAnchorElement>('a[data-sys]'))
    expect(nodes).toHaveLength(12)
    expect(nodes.every((a) => a.getAttribute('href') === `#sy-${a.dataset.sys}`)).toBe(true)
    expect(nodes.map((a) => a.getAttribute('aria-label'))).toEqual([
      'Sys 0, Online',
      'Sys 1, Online',
      'Sys 3, Online',
      'Sys 4, Online',
      'Sys 6, Online',
      'Sys 7, Online',
      'Sys 10, Online',
      'Sys 11, Online',
      'Sys 2, Offline',
      'Sys 5, Offline',
      'Sys 8, Offline',
      'Sys 9, Offline',
    ])
    // no tabindex in the HTML: without JS every node is a plain, tabbable link (HubNav adds roving)
    expect(bar.querySelector('[tabindex]')).toBeNull()
    // the description (hero.arc.focusText) is the link's description
    expect(nodes[0]).toHaveAccessibleDescription(
      'Description 0. Press Enter to show it in the Systems list.',
    )
    // nodes past the phone's 7 are hidden there; a "+5" takes the 8th slot below 768
    expect(nodes.map((a) => a.classList.contains('hub-xm'))).toEqual([
      ...Array(7).fill(false),
      ...Array(5).fill(true),
    ])
    const more = bar.querySelector('.hub-mp') as HTMLAnchorElement
    expect(more).toHaveAttribute('href', '#systems')
    expect(more).toHaveTextContent('+5')
    expect(more).toHaveAccessibleName('5 more systems. Show the Systems list.')
    expect(bar.querySelector('.hub-mw')).toBeNull()
  })

  it('offline nodes carry no text label: the logo plate (or monogram) only, status in the name', () => {
    const { container } = renderHub(PROD)
    for (const a of container.querySelectorAll<HTMLElement>('a.st-off')) {
      expect(a.getAttribute('aria-label')).toMatch(/, Offline$/)
      // the plate is aria-hidden; visible text is at most a one-letter monogram
      expect(a.querySelector('.lf')).toHaveAttribute('aria-hidden', 'true')
      expect((a.textContent ?? '').length).toBeLessThanOrEqual(1)
    }
  })

  it('positions: each node gets its ring, tablet-fan and phone-fan point as % custom properties', () => {
    const { container } = renderHub(PROD)
    const first = container.querySelector<HTMLElement>('a[data-sys="id-0"]')!
    expect(first.style.getPropertyValue('--rx')).toBe('50%')
    expect(first.style.getPropertyValue('--ry')).toBe('9%')
    expect(first.style.getPropertyValue('--tx')).not.toBe('')
    expect(first.style.getPropertyValue('--mx')).not.toBe('')
    // hidden on phones: no phone position
    const last = container.querySelector<HTMLElement>('a[data-sys="id-9"]')!
    expect(last.style.getPropertyValue('--mx')).toBe('')
  })

  it('beams per band and status: online and unknown draw in (pathLength 1), offline dashed, coming soon none', () => {
    const mixed = [sys(1, 'online'), sys(2, null), sys(3, 'offline'), sys(4, 'coming_soon')]
    const { container } = renderHub(mixed)
    for (const band of ['r', 't', 'm']) {
      const paths = Array.from(container.querySelectorAll(`.hub-svg-${band} path`))
      expect(paths.map((p) => p.getAttribute('data-beam'))).toEqual(['id-1', 'id-2', 'id-3'])
      expect(paths.map((p) => p.getAttribute('class'))).toEqual([
        'hb st-on',
        'hb st-unk',
        'hb st-off',
      ])
      expect(paths.map((p) => p.getAttribute('pathLength'))).toEqual(['1', '1', null])
      expect(container.querySelector(`.hub-svg-${band}`)).toHaveAttribute('aria-hidden', 'true')
    }
    expect(container.querySelector('a.st-soon')).toHaveAttribute('aria-label', 'Sys 4, Coming soon')
  })

  it('one system: one node and one beam per band', () => {
    const { container } = renderHub([sys(1, 'online')])
    expect(container.querySelectorAll('[role=toolbar] a')).toHaveLength(1)
    expect(container.querySelectorAll('.hub-svg-r path')).toHaveLength(1)
    expect(container.querySelectorAll('.hub-svg-m path')).toHaveLength(1)
  })

  it('50 systems: 11 nodes, "+39" at 768+ and "+43" on phones', () => {
    const many = Array.from({ length: 50 }, (_, i) =>
      sys(i, (['online', 'offline', null, 'coming_soon'] as ShownStatus[])[i % 4]),
    )
    const { container } = renderHub(many)
    expect(container.querySelectorAll('a[data-sys]')).toHaveLength(11)
    expect(container.querySelector('.hub-mw')).toHaveTextContent('+39')
    expect(container.querySelector('.hub-mp')).toHaveTextContent('+43')
  })

  it('the core is the DxT wordmark only, decorative', () => {
    const { container } = renderHub(PROD)
    const core = container.querySelector('.hub-core')!
    expect(core).toHaveAttribute('aria-hidden', 'true')
    expect(core.querySelector('svg.wm')).not.toBeNull()
    expect(core.textContent).toBe('')
  })

  it('islands get no system URL: tips get a name, word and link to the card; lights the latest check; nav the hub id', () => {
    const withUrls = PROD.map((s) => ({ ...s, url: `https://${s.id}.example.test` }) as HubSystem)
    renderHub(withUrls)
    expect(island.tip).toHaveLength(12)
    for (const t of island.tip) {
      expect(Object.keys(t).sort()).toEqual([
        'children',
        'link',
        'mark',
        'name',
        'ringSide',
        'word',
      ])
      expect(String((t.link as { href: string }).href)).toMatch(/^#sy-/)
    }
    expect(island.lights[0]).toEqual({ latestAt: '2026-12-19T11:59:00Z' })
    expect(island.nav[0]).toEqual({ hubId: 'hub' })
    const json = JSON.stringify([
      island.tip.map(({ children, ...t }) => (void children, t)),
      island.lights,
      island.nav,
    ])
    expect(json).not.toContain('https://id-')
    expect(json).not.toMatch(/"url"/)
  })

  it('ring tooltips open away from the core: the lower half below', () => {
    renderHub(PROD)
    const sides = island.tip.map((t) => t.ringSide)
    // slots 0-2 and 10-11 are in the upper half, 4-8 lower; 3 and 9 sit level with the core (top)
    expect(sides).toEqual([
      'top',
      'top',
      'top',
      'top',
      'bottom',
      'bottom',
      'bottom',
      'bottom',
      'bottom',
      'top',
      'top',
      'top',
    ])
  })
})
