import { describe, it, expect } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import Header from '@/components/layouts/Header'
import { FOOTER_COPY_DEFAULTS } from '@/lib/validations/content'

// The CMS defaults (design copy)
const copy = { descriptor: FOOTER_COPY_DEFAULTS.descriptor, nav: { ...FOOTER_COPY_DEFAULTS.nav } }

function renderHeader(isAuthenticated: boolean, overrides: Partial<typeof copy> = {}) {
  return render(<Header isAuthenticated={isAuthenticated} copy={{ ...copy, ...overrides }} />)
}

describe('Header', () => {
  it('renders a banner landmark with the sticky header class', () => {
    renderHeader(false)
    const header = screen.getByRole('banner')
    expect(header).toHaveClass('hdr')
  })

  it('renders the home lockup linking to #top with the brand accessible name', () => {
    renderHeader(false)
    const home = screen.getByRole('link', { name: 'DxT Smart Platform & Solutions - Home' })
    expect(home).toHaveAttribute('href', '#top')
    expect(home).toHaveTextContent('Smart Platform & Solutions')
    // The wordmark SVG is decorative: the link's aria-label is its name
    expect(home.querySelector('svg.wm')).toHaveAttribute('aria-hidden', 'true')
  })

  it('shows the CMS descriptor beside the wordmark', () => {
    renderHeader(false, { descriptor: 'แพลตฟอร์มอัจฉริยะ' })
    expect(screen.getByText('แพลตฟอร์มอัจฉริยะ')).toHaveClass('desc')
  })

  it('builds the home link name from the CMS descriptor (label in name)', () => {
    renderHeader(false, { descriptor: 'แพลตฟอร์มอัจฉริยะ' })
    const home = screen.getByRole('link', { name: 'DxT แพลตฟอร์มอัจฉริยะ - Home' })
    expect(home).toHaveAttribute('href', '#top')
    expect(home.getAttribute('aria-label')).toContain('แพลตฟอร์มอัจฉริยะ')
  })

  it('renders the Systems and Contact jump links inside the Main nav', () => {
    renderHeader(false)
    const nav = screen.getByRole('navigation', { name: 'Main' })
    expect(within(nav).getByRole('link', { name: 'Systems' })).toHaveAttribute('href', '#systems')
    expect(within(nav).getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '#contact')
  })

  it('keeps the label text as the accessible name of the icon jump links (below 380px)', () => {
    renderHeader(true)
    for (const name of ['Systems', 'Contact']) {
      const link = screen.getByRole('link', { name })
      expect(link).toHaveClass('navl')
      // The icon shown below 380px is hidden from assistive tech…
      const icon = link.querySelector('svg.ni')
      expect(icon).not.toBeNull()
      expect(icon).toHaveAttribute('aria-hidden', 'true')
      // …and the visually hidden label (.nl) carries the name
      expect(within(link).getByText(name)).toHaveClass('nl')
    }
  })

  it('signed out: shows the Sign in pill linking to /auth/login', () => {
    renderHeader(false)
    const pill = screen.getByRole('link', { name: 'Sign in' })
    expect(pill).toHaveAttribute('href', '/auth/login')
    // shadcn Button (asChild) in the dxInverse look; the landing's outline is the only focus ring
    expect(pill).toHaveAttribute('data-slot', 'button')
    expect(pill).toHaveClass('prs', 'bg-white', 'rounded-full', 'focus-visible:ring-0')
    expect(pill).not.toHaveClass('sib')
    expect(pill.className).not.toContain('focus-visible:ring-[3px]')
    expect(screen.queryByRole('link', { name: 'Your systems' })).not.toBeInTheDocument()
  })

  it('signed in: shows the Your systems pill linking to the Systems section (#systems)', () => {
    renderHeader(true)
    const pill = screen.getByRole('link', { name: 'Your systems' })
    expect(pill).toHaveAttribute('href', '#systems')
    expect(pill).toHaveAttribute('data-slot', 'button')
    expect(pill).toHaveClass('prs', 'bg-white', 'rounded-full')
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
  })

  it('takes every visible label from the CMS copy', () => {
    renderHeader(false, {
      nav: { systems: 'ระบบ', contact: 'ติดต่อ', signIn: 'เข้าสู่ระบบ', mySystems: 'ระบบของคุณ' },
    })
    expect(screen.getByRole('link', { name: 'ระบบ' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'ติดต่อ' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument()
  })
})
