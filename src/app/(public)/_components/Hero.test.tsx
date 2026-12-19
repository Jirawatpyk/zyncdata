import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import {
  contactContentSchema,
  heroContentSchema,
  systemsContentSchema,
} from '@/lib/validations/content'
import type { LandingSystem } from '@/lib/systems/landing'
import Hero, { type HeroProps } from './Hero'

vi.mock('@/lib/actions/contact', () => ({ submitContactAction: vi.fn() }))

// Capture what the arc island receives (and still render its children)
const arcProps: Record<string, unknown>[] = []
vi.mock('./HeroArc', () => ({
  default: (props: { children: React.ReactNode } & Record<string, unknown>) => {
    arcProps.push(props)
    return (
      <section id="top" aria-labelledby="hero-title">
        {props.children}
      </section>
    )
  },
}))

const hero = heroContentSchema.parse({
  title: 'DxT Smart Platform & Solutions',
  subtitle: 'Enterprise Access Management',
  description: 'From DxT: see which systems are live.',
})
const systemsCopy = systemsContentSchema.parse({ heading: 'Systems', subtitle: 'Every system' })
const contact = contactContentSchema.parse({})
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
      contact={contact}
      colorScheme="dxt-default"
      landingSystems={base}
      isAuthenticated={false}
      renderedAt={NOW}
      {...over}
    />,
  )
}

beforeEach(() => {
  arcProps.length = 0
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

  it('legend: total, counts with marks, and the last check time', () => {
    const { container } = renderHero()
    const legend = container.querySelector('.hleg')!
    expect(legend).toHaveTextContent('4 systems:')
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

  it('signed out: the hero contact form, and no system URL anywhere', () => {
    const { container } = renderHero()
    expect(container.querySelector('form')).toHaveAttribute('aria-labelledby', 'talk')
    expect(container.querySelector('#h-name')).toBeInTheDocument()
    expect(container.querySelector('input[name=source]')).toHaveValue('hero')
    expect(container.querySelector('#your-systems')).toBeNull()
    for (const url of Object.values(URLS)) expect(container.innerHTML).not.toContain(url)
  })

  it('the arc island gets only id, name, status, description and check time: no url, no logo', () => {
    renderHero({ landingSystems: signedIn, isAuthenticated: true })
    const props = arcProps[0] as { systems: Record<string, unknown>[] }
    expect(props.systems).toHaveLength(4)
    for (const s of props.systems) expect(Object.keys(s).sort()).toEqual(['description', 'id', 'lastCheckedAt', 'name', 'status'])
    const data = { ...(props as Record<string, unknown>), children: null }
    expect(JSON.stringify(data)).not.toContain('example.com')
    expect(JSON.stringify(data)).not.toContain('/logos/')
  })

  it('signed in: #your-systems has one pill per online system, opening its URL in a new tab, with status and new-tab text', () => {
    const { container } = renderHero({ landingSystems: signedIn, isAuthenticated: true })
    expect(container.querySelector('form')).toBeNull()
    const panel = container.querySelector('#your-systems') as HTMLElement
    expect(within(panel).getByRole('heading', { level: 2, name: 'Your systems' })).toBeInTheDocument()
    expect(within(panel).getByRole('link', { name: 'See all systems' })).toHaveAttribute('href', '#systems')
    const list = within(panel).getByRole('list', { name: 'Your systems' })
    const links = within(list).getAllByRole('link')
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['https://tinedy.example.com', 'https://eneos.example.com'])
    for (const a of links) {
      expect(a).toHaveAttribute('target', '_blank')
      expect(a).toHaveAttribute('rel', 'noopener noreferrer')
      expect(a).toHaveTextContent('(opens in a new tab)')
    }
    expect(links[0]).toHaveAccessibleName(/TINEDY.*Online · checked 1 min ago.*\(opens in a new tab\)/)
    // one pill per online system: offline and coming-soon systems stay in the Systems list
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(panel).not.toHaveTextContent('QERP')
    expect(panel).not.toHaveTextContent('SLS')
    // logo with an initial tile fallback; no logo: the tile
    expect(items[0].querySelector('img.lg')).toHaveAttribute('src', '/logos/tinedy.svg')
    expect(items[0].querySelector('.lg-tile')).toHaveTextContent('T')
    expect(items[1].querySelector('img')).toBeNull()
    expect(items[1].querySelector('.lg-tile')).toHaveTextContent('E')
  })

  it('signed in: "Need another system" links to #contact', () => {
    renderHero({ landingSystems: signedIn, isAuthenticated: true })
    expect(screen.getByText(hero.mine.contactLead)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: hero.mine.contactLink })).toHaveAttribute('href', '#contact')
  })

  it('signed in with nothing to open: the empty text', () => {
    const soon = signedIn.filter((s) => s.status === 'coming_soon')
    const { container } = renderHero({ landingSystems: soon, isAuthenticated: true })
    const panel = container.querySelector('#your-systems') as HTMLElement
    expect(panel).toHaveTextContent(hero.mine.empty)
    expect(within(panel).queryByRole('list')).toBeNull()
  })
})
