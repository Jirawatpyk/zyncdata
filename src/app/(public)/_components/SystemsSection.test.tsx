import { describe, it, expect } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { pillarsContentSchema, systemsContentSchema } from '@/lib/validations/content'
import type { LandingSystem } from '@/lib/systems/landing'
import SystemsSection, { signInHref, type SystemsSectionProps } from './SystemsSection'

const systemsCopy = systemsContentSchema.parse({
  heading: 'Systems',
  subtitle: 'Every DxT system in the portal, grouped by business line.',
})
const pillars = pillarsContentSchema.parse({
  heading: 'Our Pillars',
  items: [
    {
      title: 'DxT Smart Platform',
      description: 'Unified ecosystem.',
      url: 'https://platform.example.org/',
      icon: 'building',
      category: 'dxt_smart_platform',
      linkLabel: 'Sign in at platform.example.org',
    },
    {
      title: 'DxT Solutions',
      description: 'AI-powered platforms.',
      url: 'https://www.dxt-solutions.example/',
      icon: 'lightbulb',
      category: 'dxt_solutions',
    },
    { title: 'DxT AI & Data', description: 'Data services.', url: null, icon: 'brain', category: null },
    { title: 'DxT Game', description: 'Game localization.', url: null, icon: 'gamepad', category: 'dxt_game' },
  ],
})
const NOW = Date.parse('2026-12-19T12:00:00Z')

const sys = (o: Partial<LandingSystem> & Pick<LandingSystem, 'id' | 'name'>): LandingSystem => ({
  description: `${o.name} description`,
  status: 'coming_soon',
  lastCheckedAt: null,
  logoUrl: null,
  category: 'dxt_smart_platform',
  ...o,
})

const ID = (n: number) => `00000000-0000-4000-a000-0000000000${String(n).padStart(2, '0')}`

const base: LandingSystem[] = [
  sys({ id: ID(1), name: 'TINEDY', status: 'online', lastCheckedAt: '2026-12-19T11:59:00Z', logoUrl: '/logos/tinedy.svg' }),
  sys({ id: ID(2), name: 'SLS' }),
  sys({ id: ID(3), name: 'QERP', status: 'offline', lastCheckedAt: '2026-12-19T11:50:00Z' }),
  sys({ id: ID(4), name: 'VOCA', status: null, category: 'dxt_solutions' }),
  sys({ id: ID(5), name: 'ENEOS', status: 'online', category: 'dxt_solutions', lastCheckedAt: '2026-12-19T11:58:00Z' }),
  sys({ id: ID(6), name: 'Hearthstone', category: 'dxt_game', description: null }),
  sys({ id: ID(7), name: 'Stray', status: 'online', category: null }),
  sys({ id: ID(8), name: 'Other One', category: 'other' }),
]

const URLS: Record<string, string> = {
  TINEDY: 'https://tinedy.example.com',
  SLS: 'https://sls.example.com',
  QERP: 'https://qerp.example.com',
  VOCA: 'https://voca.example.com',
  ENEOS: 'https://eneos.example.com',
  Hearthstone: 'https://hearthstone.example.com',
  Stray: 'https://stray.example.com',
  'Other One': 'https://other.example.com',
}
// getLandingSystems never gives a coming-soon system a url; the chips must not render one even if it did
const signedIn = base.map((s) => ({ ...s, url: URLS[s.name] }))

const props = (over: Partial<SystemsSectionProps> = {}): SystemsSectionProps => ({
  systems: systemsCopy,
  pillars,
  landingSystems: base,
  isAuthenticated: false,
  signInLabel: 'Sign in',
  renderedAt: NOW,
  ...over,
})

const renderSection = (over: Partial<SystemsSectionProps> = {}) => render(<SystemsSection {...props(over)} />)

const rowTitles = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('.row h3')).map((h) => h.textContent)
const rowOf = (title: string) => screen.getByRole('heading', { level: 3, name: title }).closest('.row') as HTMLElement

describe('SystemsSection', () => {
  it('heading and subtitle from systems.* copy, labelling the #systems section', () => {
    renderSection()
    const section = screen.getByRole('region', { name: 'Systems' })
    expect(section).toHaveAttribute('id', 'systems')
    expect(section).toHaveTextContent(systemsCopy.subtitle)
  })

  it('one row per pillar in CMS order, then the catch-all row for null, other and unmapped categories', () => {
    const { container } = renderSection()
    expect(rowTitles(container)).toEqual(['DxT Smart Platform', 'DxT Solutions', 'DxT AI & Data', 'DxT Game', 'Other'])
    const other = rowOf('Other')
    expect(within(other).getByText('Stray')).toBeInTheDocument()
    expect(within(other).getByText('Other One')).toBeInTheDocument()
    // the catch-all row has no icon, the pillar rows do
    expect(other.querySelector('.ricon')).toBeNull()
    expect(rowOf('DxT Game').querySelector('.ricon')).not.toBeNull()
  })

  it('omits the catch-all row when every system maps to a pillar', () => {
    const { container } = renderSection({ landingSystems: base.slice(0, 6) })
    expect(rowTitles(container)).not.toContain('Other')
  })

  it('maps a category that no pillar links to into the catch-all row', () => {
    const noGame = { ...pillars, items: pillars.items.filter((p) => p.category !== 'dxt_game') }
    renderSection({ pillars: noGame })
    expect(within(rowOf('Other')).getByText('Hearthstone')).toBeInTheDocument()
  })

  it('row meta: total and non-zero counts, or "all coming soon"', () => {
    renderSection()
    expect(rowOf('DxT Smart Platform').querySelector('.rmeta')).toHaveTextContent('3 systems, 1 online, 1 offline')
    expect(rowOf('DxT Solutions').querySelector('.rmeta')).toHaveTextContent('2 systems, 1 online, 1 status unknown')
    expect(rowOf('DxT Game').querySelector('.rmeta')).toHaveTextContent('1 system, all coming soon')
    expect(rowOf('DxT AI & Data').querySelector('.rmeta')).toBeNull()
  })

  it('a business line without a category (null): no systems slot, no empty text, its photo as the banner, its link kept', () => {
    const withLink = {
      ...pillars,
      items: pillars.items.map((p) => (p.category === null ? { ...p, url: 'https://ai.example.org/' } : p)),
    }
    renderSection({ pillars: withLink })
    const row = rowOf('DxT AI & Data')
    expect(row.querySelector('.rempty')).toBeNull()
    expect(row.querySelector('.plist')).toBeNull()
    expect(row).not.toHaveTextContent(pillars.emptyText)
    const photo = row.querySelector('.rbody > .lph-banner')
    expect(photo).toHaveAttribute('aria-hidden', 'true')
    expect(photo).toHaveAttribute('data-line-photo', 'data')
    expect(photo?.querySelector('img')).toHaveAttribute('alt', '')
    expect(row.querySelector('.lph-tile')).toBeNull()
    expect(within(row).getByRole('link', { name: /ai\.example\.org/ })).toHaveAttribute('href', 'https://ai.example.org/')
    // only the null-category line gets the banner
    expect(document.querySelectorAll('.lph-banner')).toHaveLength(1)
  })

  it('lines with systems show their photo as a tile, last in the text column (inside the row reveal)', () => {
    renderSection()
    for (const [title, photo] of [
      ['DxT Smart Platform', 'platform'],
      ['DxT Solutions', 'solutions'],
    ]) {
      const tile = rowOf(title).querySelector('.lph-tile')!
      expect(tile).toHaveAttribute('data-line-photo', photo)
      expect(tile.parentElement).toHaveClass('rcol')
      expect(tile.parentElement?.lastElementChild).toBe(tile)
      expect(tile.querySelector('img')).toHaveAttribute('loading', 'lazy')
    }
    // the photo sits inside the row's columns: the row still has exactly two column divs
    expect(rowOf('DxT Smart Platform').querySelectorAll(':scope > div')).toHaveLength(2)
  })

  it('an icon with no photo (gamepad) and the catch-all row show no photo and no placeholder', () => {
    const items = pillars.items.map((p) => (p.category === null ? { ...p, icon: 'gamepad' } : p))
    renderSection({ pillars: { ...pillars, items } })
    expect(rowOf('DxT Game').querySelector('.lph')).toBeNull()
    expect(rowOf('DxT AI & Data').querySelector('.lph')).toBeNull()
    expect(document.querySelectorAll('.lph')).toHaveLength(2)
  })

  it('a business line with no photo and no systems spans the row (row-solo): no empty systems column', () => {
    const items = pillars.items.map((p) => (p.category === null ? { ...p, icon: 'gamepad' } : p))
    renderSection({ pillars: { ...pillars, items } })
    const row = rowOf('DxT AI & Data')
    expect(row).toHaveClass('row', 'row-solo')
    expect(row.querySelector('.rbody')).toBeNull()
    // only its text column (the row reveal's `col`), still complete
    expect(row.querySelectorAll(':scope > div')).toHaveLength(1)
    expect(row.querySelector('.rcol')).toHaveTextContent('Data services.')
    // a business line with a photo keeps its two columns; rows with systems are never solo
    expect(document.querySelectorAll('.row-solo')).toHaveLength(1)
    expect(rowOf('DxT Game')).not.toHaveClass('row-solo')
  })

  it('a categorised business line with no systems: a card-shaped slot in the card grid, with emptyText and a link to #contact', () => {
    const noGame = base.filter((x) => x.category !== 'dxt_game')
    renderSection({ landingSystems: noGame })
    const row = rowOf('DxT Game')
    const empty = row.querySelector('.rempty')!
    // in the card grid, so it is exactly one card wide
    expect(empty.parentElement).toHaveClass('plist')
    expect(empty.parentElement?.parentElement).toHaveClass('rbody')
    expect(empty).toHaveTextContent(pillars.emptyText)
    expect(within(empty as HTMLElement).getByRole('link', { name: pillars.emptyLink })).toHaveAttribute('href', '#contact')
    expect(row.querySelector('.lph')).toBeNull()
    expect(document.querySelectorAll('.rempty')).toHaveLength(1)
  })

  it('no systems at all: one section-level empty state, no per-row empty notes, no sign-in note', () => {
    const { container } = renderSection({ landingSystems: [] })
    expect(container.querySelector('.sysempty')).toHaveTextContent(systemsCopy.empty)
    expect(container.querySelectorAll('.rempty')).toHaveLength(0)
    expect(container.querySelector('.sysnote')).toBeNull()
    expect(rowTitles(container)).toEqual(['DxT Smart Platform', 'DxT Solutions', 'DxT AI & Data', 'DxT Game'])
  })

  it('cards for live, offline and unknown systems (online first), chips for coming soon', () => {
    renderSection()
    const row = rowOf('DxT Smart Platform')
    const cards = row.querySelectorAll('.plist > li > *')
    expect(Array.from(cards).map((c) => c.querySelector('.pnm')?.textContent)).toEqual(['TINEDY', 'QERP'])
    const chips = within(row).getAllByRole('button')
    expect(chips.map((c) => c.textContent)).toEqual(['SLS'])
    expect(row.querySelector('.plbl')).toHaveTextContent(pillars.pipelineLabel)
    expect(within(row).getByRole('list', { name: pillars.pipelineLabel })).toBeInTheDocument()
  })

  it('every card and chip root carries the anchor id the arc flies to', () => {
    const { container } = renderSection()
    for (const s of base) expect(container.querySelector(`#sy-${s.id}`)).not.toBeNull()
    // only the inert card takes programmatic focus; links and buttons already can
    expect(container.querySelector(`#sy-${ID(3)}`)).toHaveAttribute('tabindex', '-1')
    expect(container.querySelector(`#sy-${ID(1)}`)).not.toHaveAttribute('tabindex')
  })

  it('chips: a button with its status in the name, described by the system description', () => {
    renderSection()
    const chip = screen.getByRole('button', { name: 'SLS, Coming soon' })
    // the panel is a visual copy of the description, so no aria-expanded (nothing to expand into)
    expect(chip).not.toHaveAttribute('aria-expanded')
    expect(chip).toHaveAttribute('data-on', 'false')
    expect(chip).toHaveAttribute('id', `sy-${ID(2)}`)
    expect(chip).toHaveAccessibleDescription('SLS description')
    // no description: no describedby
    expect(screen.getByRole('button', { name: 'Hearthstone, Coming soon' })).not.toHaveAttribute('aria-describedby')
  })

  it('status words and check times (offline red diamond, unknown ring)', () => {
    const { container } = renderSection()
    expect(container.querySelector(`#sy-${ID(1)}`)).toHaveTextContent('Online · checked 1 min ago')
    const offline = container.querySelector(`#sy-${ID(3)}`)!
    expect(offline).toHaveTextContent('Offline · checked 10 min ago')
    expect(offline.querySelector('.pst-off .pdot.d-off')).not.toBeNull()
    expect(container.querySelector(`#sy-${ID(4)}`)).toHaveTextContent('Status unknown')
    expect(container.querySelector(`#sy-${ID(4)} .pdot.d-unk`)).not.toBeNull()
  })

  it('offline cards are inert groups named by their name and status', () => {
    renderSection()
    const card = screen.getByRole('group', { name: /QERP/ })
    expect(card).toHaveAccessibleName('QERP Offline · checked 10 min ago')
    expect(card.closest('a')).toBeNull()
    // focusable for the hub's node-to-card jump, named by aria-labelledby (no aria-label)
    expect(card).toHaveAttribute('tabindex', '-1')
    expect(card).toHaveAttribute('aria-labelledby', `sy-${ID(3)}-n sy-${ID(3)}-st`)
    expect(card).not.toHaveAttribute('aria-label')
    expect(card).toHaveClass('ps')
    expect(card.querySelector('.pdot.d-off')).not.toBeNull()
  })

  it('logos sit in the one LogoFrame, the monogram behind; no logo: the monogram alone', () => {
    const { container } = renderSection()
    const tinedy = container.querySelector(`#sy-${ID(1)}`)!
    expect(tinedy.querySelector('.lf > img.lf-img[data-logo]')).toHaveAttribute('src', '/logos/tinedy.svg')
    expect(tinedy.querySelector('.lf > img + .lf-mono')).toHaveTextContent('T')
    const voca = container.querySelector(`#sy-${ID(4)}`)!
    expect(voca.querySelector('img')).toBeNull()
    expect(voca.querySelector('.lf > .lf-mono')).toHaveTextContent('V')
    // offline cards use the same frame
    expect(container.querySelector(`#sy-${ID(3)} .lf > .lf-mono`)).toHaveTextContent('Q')
    // no per-category inline tile colours any more
    expect(container.querySelector('.lf [style]')).toBeNull()
  })

  it('a logo that fails to load falls back to the monogram (LogoFallback on #systems)', () => {
    const { container } = renderSection()
    const img = container.querySelector<HTMLImageElement>(`#sy-${ID(1)} img[data-logo]`)!
    expect(img.hidden).toBe(false)
    fireEvent.error(img)
    expect(img.hidden).toBe(true)
    // the CSS shows .lf-img[hidden] + .lf-mono; the monogram is the very next sibling
    expect(img.nextElementSibling).toHaveClass('lf-mono')
  })

  it('gateway rail, server-rendered complete: two rails and tip lights (no leg stubs), two nodes per row, nothing armed', () => {
    const html = renderToStaticMarkup(<SystemsSection {...props()} />)
    const { container } = renderSection()
    const sys = container.querySelector('#systems')!
    for (const side of ['l', 'r']) {
      expect(sys.querySelectorAll('.rstub')).toHaveLength(0)
      for (const k of ['rail', 'rh']) {
        const el = sys.querySelectorAll(`:scope > .${k}.rs-${side}`)
        expect(el).toHaveLength(1)
        expect(el[0]).toHaveAttribute('aria-hidden', 'true')
      }
    }
    const rows = sys.querySelectorAll('.row')
    for (const row of Array.from(rows)) {
      const nodes = row.querySelectorAll(':scope > span.rn')
      expect(Array.from(nodes).map((n) => n.className)).toEqual(['rn rs-l', 'rn rs-r'])
      expect(nodes[0]).toHaveAttribute('aria-hidden', 'true')
      expect(nodes[0].querySelector('i')).not.toBeNull()
      // the reveal hides only the row's divs (.rv0 > div), never its rail nodes
      expect(Array.from(row.children).filter((c) => c.tagName === 'DIV').map((c) => c.className)).toEqual(['rcol', 'rbody'])
    }
    // the finished look: no mode, no armed rows, no inline transforms
    expect(html).not.toMatch(/\brv0\b|\brl\b|\brj\b|nostub|transform/)
    expect(sys.querySelectorAll('.row').length).toBeGreaterThan(0)
  })

  describe('signed out', () => {
    it('online and unknown cards link to sign-in with ?next= back to the card', () => {
      renderSection()
      const card = screen.getByRole('link', { name: /^TINEDY, Online\. Sign in to open/ })
      expect(card).toHaveAttribute('href', `/auth/login?next=%2F%23sy-${ID(1)}`)
      // the check time lives in the description, from the live status line (it refreshes)
      expect(card).toHaveAccessibleDescription('Online · checked 1 min ago')
      expect(card.getAttribute('aria-label')).not.toMatch(/checked/)
      expect(card).not.toHaveAttribute('target')
      expect(card).toHaveTextContent(systemsCopy.signInCta)
      expect(screen.getByRole('link', { name: /^VOCA, Status unknown\. Sign in to open/ })).toHaveAttribute(
        'href',
        `/auth/login?next=%2F%23sy-${ID(4)}`,
      )
    })

    it('shows the signed-out note with a sign-in link', () => {
      const { container } = renderSection()
      const note = container.querySelector('.sysnote')!
      expect(note).toHaveTextContent(systemsCopy.signedOutNote)
      expect(within(note as HTMLElement).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/auth/login')
    })

    it('no sign-in note when nothing can be opened', () => {
      const { container } = renderSection({ landingSystems: base.filter((s) => s.status === 'coming_soon') })
      expect(container.querySelector('.sysnote')).toBeNull()
    })

    it('no system URL anywhere in the rendered HTML (hrefs included), even if systems carried one', () => {
      // isAuthenticated decides: systems that (wrongly) still carry a url must not render it signed out
      const html = renderToStaticMarkup(<SystemsSection {...props({ landingSystems: signedIn })} />)
      for (const url of Object.values(URLS)) expect(html).not.toContain(url)
      expect(html).not.toContain('example.com')
      expect(html).not.toContain('coming-soon')
      const hrefs = Array.from(html.matchAll(/<a [^>]*href="([^"]*)"/g)).map((m) => m[1])
      for (const href of hrefs) expect(href).toMatch(/^(\/auth\/login(\?next=%2F%23sy-[0-9a-f-]+)?|#contact|https:\/\/(platform\.example\.org|www\.dxt-solutions\.example)\/)$/)
    })
  })

  describe('signed in', () => {
    it('open cards link to the real URL in a new tab, with the openAria name and new-tab text', () => {
      renderSection({ isAuthenticated: true, landingSystems: signedIn })
      const card = screen.getByRole('link', { name: /^TINEDY, Online\. Open: TINEDY description/ })
      expect(card).toHaveAttribute('href', 'https://tinedy.example.com')
      expect(card).toHaveAccessibleDescription('Online · checked 1 min ago')
      expect(card).toHaveAttribute('target', '_blank')
      expect(card).toHaveAttribute('rel', 'noopener noreferrer')
      expect(card.querySelector('.sr')).toHaveTextContent(systemsCopy.newTab)
      expect(screen.getByRole('link', { name: /^Stray, Online\. Open/ })).toHaveAttribute('href', 'https://stray.example.com')
    })

    it('offline stays inert, coming soon stays a chip (never a system URL), no sign-in note', () => {
      const { container } = renderSection({ isAuthenticated: true, landingSystems: signedIn })
      expect(screen.getByRole('group', { name: /QERP/ })).toBeInTheDocument()
      expect(container.innerHTML).not.toContain('https://qerp.example.com')
      expect(screen.getByRole('button', { name: 'SLS, Coming soon' })).toBeInTheDocument()
      expect(container.querySelector('.sysnote')).toBeNull()
      expect(container.innerHTML).not.toContain('/auth/login')
    })

    it('coming-soon chips link nowhere: no details link, no system URL, chips only (the design)', () => {
      const { container } = renderSection({ isAuthenticated: true, landingSystems: signedIn })
      for (const name of ['SLS', 'Hearthstone', 'Other One']) {
        const chip = screen.getByRole('button', { name: `${name}, Coming soon` })
        expect(chip.closest('li')?.querySelector('a')).toBeNull()
      }
      for (const url of ['https://sls.example.com', 'https://hearthstone.example.com', 'https://other.example.com'])
        expect(container.innerHTML).not.toContain(url)
      expect(container.innerHTML).not.toContain('coming-soon')
      expect(container.querySelectorAll('.pul a')).toHaveLength(0)
    })
  })

  describe('pillar links', () => {
    it('https link with its linkLabel, else "Visit {domain}", opening in a new tab', () => {
      renderSection()
      const a = screen.getByRole('link', { name: /Sign in at platform\.example\.org/ })
      expect(a).toHaveAttribute('href', 'https://platform.example.org/')
      expect(a).toHaveAttribute('target', '_blank')
      expect(a).toHaveTextContent(systemsCopy.newTab)
      expect(screen.getByRole('link', { name: /^Visit dxt-solutions\.example/ })).toHaveAttribute(
        'href',
        'https://www.dxt-solutions.example/',
      )
    })

    it('a pillar without a url (or hidden by the page) renders no link', () => {
      const hidden = { ...pillars, items: pillars.items.map((p, i) => (i === 0 ? { ...p, url: null, linkLabel: '' } : p)) }
      renderSection({ pillars: hidden })
      expect(screen.queryByRole('link', { name: /platform\.example\.org/ })).toBeNull()
      expect(rowOf('DxT Smart Platform').querySelector('.rlink')).toBeNull()
    })
  })

  it('two pillars whose titles slug the same get distinct row and pipeline-label ids', () => {
    const twins = {
      ...pillars,
      items: [
        { ...pillars.items[0], title: 'DxT ระบบ' },
        { ...pillars.items[3], title: 'DxT งาน' },
      ],
    }
    const { container } = renderSection({ pillars: twins })
    const ids = Array.from(container.querySelectorAll('[id]')).map((e) => e.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(container.querySelector('#sys-dxt')).not.toBeNull()
    expect(container.querySelector('#sys-dxt-2')).not.toBeNull()
    // each pipeline list is labelled by its own row's label
    const lists = Array.from(container.querySelectorAll('ul.pul'))
    expect(lists.map((l) => l.getAttribute('aria-labelledby'))).toEqual(['pl-dxt', 'pl-dxt-2', 'pl-other'])
  })

  it('signInHref encodes the return target', () => {
    expect(signInHref('sy-abc')).toBe('/auth/login?next=%2F%23sy-abc')
  })
})
