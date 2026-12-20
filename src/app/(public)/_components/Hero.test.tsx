import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { heroContentSchema, systemsContentSchema } from '@/lib/validations/content'
import type { LandingSystem } from '@/lib/systems/landing'
import Hero, { type HeroProps } from './Hero'

// Capture what the hub receives (its own tests cover its markup and islands)
const hubProps: Record<string, unknown>[] = []
vi.mock('./HeroHub', () => ({
  default: (props: Record<string, unknown>) => {
    hubProps.push(props)
    return <div role="toolbar" aria-label="hub" />
  },
}))

const hero = heroContentSchema.parse({
  title: 'DxT Smart Platform & Solutions',
  subtitle: 'Enterprise Access Management',
  description: 'From DxT: see which systems are live.',
})
const systemsCopy = systemsContentSchema.parse({ heading: 'Systems', subtitle: 'Every system' })
const NOW = Date.parse('2026-12-19T12:00:00Z')

const base: LandingSystem[] = [
  {
    id: '00000000-0000-4000-a000-000000000001',
    name: 'TINEDY',
    description: 'Task and calendar management',
    status: 'online',
    lastCheckedAt: '2026-12-19T11:59:00Z',
    logoUrl: '/logos/tinedy.svg',
    category: 'dxt_smart_platform',
  },
  {
    id: '00000000-0000-4000-a000-000000000002',
    name: 'SLS',
    description: 'Speech services',
    status: 'coming_soon',
    lastCheckedAt: null,
    logoUrl: null,
    category: 'dxt_smart_platform',
  },
  {
    id: '00000000-0000-4000-a000-000000000003',
    name: 'ENEOS',
    description: 'Energy monitoring',
    status: 'online',
    lastCheckedAt: '2026-12-19T11:58:00Z',
    logoUrl: null,
    category: 'dxt_solutions',
  },
  {
    id: '00000000-0000-4000-a000-000000000004',
    name: 'QERP',
    description: 'ERP',
    status: 'offline',
    lastCheckedAt: '2026-12-19T11:50:00Z',
    logoUrl: null,
    category: 'dxt_solutions',
  },
]

const URLS: Record<string, string> = {
  TINEDY: 'https://tinedy.example.com',
  ENEOS: 'https://eneos.example.com',
  QERP: 'https://qerp.example.com',
}
// as getLandingSystems: coming-soon systems carry no url, signed in or out
const signedIn = base.map((s) => (URLS[s.name] ? { ...s, url: URLS[s.name] } : s))

function renderHero(over: Partial<HeroProps> = {}) {
  return render(
    <Hero
      hero={hero}
      systems={systemsCopy}
      landingSystems={base}
      isAuthenticated={false}
      renderedAt={NOW}
      {...over}
    />,
  )
}

beforeEach(() => {
  hubProps.length = 0
})

describe('Hero', () => {
  it('H1 is hero.statement, whole for screen readers, split into rising words', () => {
    const { container } = renderHero()
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1).toHaveAttribute('id', 'hero-title')
    expect(h1).toHaveTextContent(hero.statement)
    expect(container.querySelectorAll('h1 .wd')).toHaveLength(9)
    expect(container.querySelector('h1 [aria-hidden="true"]')).toBeInTheDocument()
    // subtitle runs in at the start of the description
    const sub = container.querySelector('.hsub')!
    expect(sub.querySelector('strong')).toHaveTextContent(hero.subtitle)
    expect(sub).toHaveTextContent(hero.description)
  })

  it('a description saved as rich text (older rows) shows as its text, never as literal tags', () => {
    const { container } = renderHero({ hero: { ...hero, description: '<p>From <strong>DxT</strong>.</p><p>Live.</p>' } })
    const sub = container.querySelector('.hsub')!
    expect(sub).toHaveTextContent('From DxT. Live.')
    expect(sub.textContent).not.toContain('<p>')
    // only the subtitle is bold: no markup from the description is rendered
    expect(sub.querySelectorAll('strong')).toHaveLength(1)
  })

  it('a hub logo that fails to load gives way to its monogram: one LogoFallback island scoped to #top', () => {
    const { container } = renderHero()
    const top = container.querySelector('section#top')!
    const img = document.createElement('img')
    img.setAttribute('data-logo', '')
    top.querySelector('.hhub')!.appendChild(img)
    fireEvent.error(img)
    expect(img.hidden).toBe(true)
  })

  it('the hero section: H1-named #top, text, then the hub, then the actions', () => {
    const { container } = renderHero()
    const top = container.querySelector('section#top')!
    expect(top).toHaveAttribute('aria-labelledby', 'hero-title')
    expect(top).toHaveClass('htop')
    expect(top).not.toHaveClass('h0')
    const kids = Array.from(top.querySelector('.hin')!.children).map((c) => c.className)
    expect(kids).toEqual(['htext', 'hhub', 'hact'])
  })

  it('the background photo sits first in #top, behind the content, signed out, signed in and with no systems', () => {
    for (const over of [{}, { isAuthenticated: true, landingSystems: signedIn }, { landingSystems: [] }]) {
      const { container, unmount } = renderHero(over)
      const top = container.querySelector('section#top')!
      expect(top.firstElementChild).toHaveClass('hph')
      expect(top.querySelectorAll('.hph img')).toHaveLength(1)
      expect(top.querySelector('.hph img')).toHaveAttribute('fetchpriority', 'high')
      unmount()
    }
  })

  it('no systems: no hub at all, one centred column (.h0)', () => {
    const { container } = renderHero({ landingSystems: [] })
    expect(container.querySelector('section#top')).toHaveClass('h0')
    expect(container.querySelector('.hhub')).toBeNull()
    expect(container.querySelector('[role=toolbar]')).toBeNull()
    expect(hubProps).toHaveLength(0)
  })

  it('signed in: the same hero as signed out (hub and actions; no panel, no .h-in)', () => {
    const { container } = renderHero({ landingSystems: signedIn, isAuthenticated: true })
    const top = container.querySelector('section#top')!
    expect(top).not.toHaveClass('h-in')
    const kids = Array.from(top.querySelector('.hin')!.children).map((c) => c.className)
    expect(kids).toEqual(['htext', 'hhub', 'hact'])
    expect(container.querySelector('#your-systems')).toBeNull()
    expect(container.querySelector('#mine-h')).toBeNull()
  })

  it('legend: online leads (no total, no colon), the other counts are quiet, then the last check time', () => {
    const { container } = renderHero()
    const legend = container.querySelector('.hleg')!
    expect(legend).not.toHaveTextContent('4 systems')
    expect(legend.textContent).not.toContain(':')
    expect(legend.textContent!.startsWith('2 online')).toBe(true)
    expect(legend.querySelector('.lg-lead')).toHaveTextContent('2 online')
    expect(Array.from(legend.querySelectorAll('.lg-q')).map((g) => g.textContent)).toEqual([
      '1 offline, ',
      '1 coming soon. ',
      'last check 1 min ago',
    ])
    expect(legend).toHaveTextContent('2 online')
    expect(legend).toHaveTextContent('1 offline')
    expect(legend).toHaveTextContent('1 coming soon')
    // the most recent check among live systems: TINEDY, 1 min ago
    expect(legend).toHaveTextContent('last check 1 min ago')
    expect(legend.querySelectorAll('.mk')).toHaveLength(4)
  })

  it('legend with 0 systems: hero.legend.liveNone', () => {
    const { container } = renderHero({ landingSystems: [] })
    expect(container.querySelector('.hleg')).toHaveTextContent('Systems are being added to the portal.')
    expect(container.querySelectorAll('.hleg .mk')).toHaveLength(0)
  })

  it('signed out: "Sign in" (primary, to the sign-in page) then "Talk to DxT" (to the contact heading)', () => {
    const { container } = renderHero()
    const acts = container.querySelector('.hact .hcta')!
    const links = within(acts as HTMLElement).getAllByRole('link')
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Sign in', '/auth/login'],
      ['Talk to DxT', '#contact-h'],
    ])
    // shadcn Button asChild: the white pill, then the white outline pill; the landing's outline is
    // the only focus ring; 52px tall with 18px text
    expect(links[0]).toHaveAttribute('data-slot', 'button')
    expect(links[0]).toHaveClass('bg-white', 'text-[#1b2329]', 'rounded-full', 'h-[52px]', 'text-lg', 'prs', 'focus-visible:ring-0')
    expect(links[1]).toHaveClass('bg-transparent', 'text-white', 'border-white/55', 'rounded-full', 'h-[52px]', 'text-lg', 'prs')
    expect(links[1]).not.toHaveClass('bg-white')
    // same tab: the sign-in page, then back to the landing
    expect(links[0]).not.toHaveAttribute('target')
  })

  it('signed in: "Your systems" (primary, to #systems) replaces Sign in; "Talk to DxT" stays', () => {
    const { container } = renderHero({ landingSystems: signedIn, isAuthenticated: true })
    const links = within(container.querySelector('.hcta') as HTMLElement).getAllByRole('link')
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Your systems', '#systems'],
      ['Talk to DxT', '#contact-h'],
    ])
    expect(links[0]).toHaveClass('bg-white', 'h-[52px]')
    expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull()
  })

  it('the action labels are CMS copy (hero.actions)', () => {
    const custom = { ...hero, actions: { signIn: 'เข้าสู่ระบบ', talk: 'คุยกับ DxT', mySystems: 'ระบบของคุณ' } }
    renderHero({ hero: custom })
    expect(screen.getByRole('link', { name: 'เข้าสู่ระบบ' })).toHaveAttribute('href', '/auth/login')
    expect(screen.getByRole('link', { name: 'คุยกับ DxT' })).toHaveAttribute('href', '#contact-h')
    const { container } = renderHero({ hero: custom, isAuthenticated: true, landingSystems: signedIn })
    expect(within(container.querySelector('.hcta') as HTMLElement).getByRole('link', { name: 'ระบบของคุณ' })).toHaveAttribute('href', '#systems')
  })

  it('no systems: one centred column still has both actions', () => {
    const { container } = renderHero({ landingSystems: [] })
    expect(within(container.querySelector('.hcta') as HTMLElement).getAllByRole('link')).toHaveLength(2)
  })

  it('the hero has no form and no system URL anywhere, signed out or in', () => {
    for (const over of [{}, { isAuthenticated: true, landingSystems: signedIn }]) {
      const { container, unmount } = renderHero(over)
      expect(container.querySelector('form')).toBeNull()
      expect(container.querySelector('#talk, #h-name, input[name=source]')).toBeNull()
      for (const url of Object.values(URLS)) expect(container.innerHTML).not.toContain(url)
      expect(container.innerHTML).not.toContain('example.com')
      expect(container.querySelector('[target=_blank]')).toBeNull()
      unmount()
    }
  })

  it('the hub gets only id, name, status, description, check time and logo: never a url, signed in or out', () => {
    const ALLOWED = ['description', 'id', 'lastCheckedAt', 'logo', 'name', 'status']
    for (const isAuthenticated of [true, false]) {
      hubProps.length = 0
      renderHero({ landingSystems: isAuthenticated ? signedIn : base, isAuthenticated })
      const props = hubProps[0] as { systems: Record<string, unknown>[]; copy: Record<string, unknown> }
      expect(props.systems).toHaveLength(4)
      for (const s of props.systems) expect(Object.keys(s).every((k) => ALLOWED.includes(k))).toBe(true)
      expect(props.systems[0].logo).toBe('/logos/tinedy.svg')
      expect(JSON.stringify(props)).not.toContain('example.com')
      // CMS copy: the toolbar name, node description, the "+N" text and name, and the status words
      expect(props.copy).toMatchObject({ label: hero.arc.label, focusText: hero.arc.focusText, more: hero.hub.more, moreAria: hero.hub.moreAria })
    }
  })
})
