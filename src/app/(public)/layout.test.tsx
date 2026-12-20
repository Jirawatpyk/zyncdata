import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { JSX } from 'react'
import PublicLayout, { viewport } from './layout'
import Header from '@/components/layouts/Header'
import Footer from '@/components/layouts/Footer'
import { createMockLandingPageContent, createMockContactContent } from '@/lib/test-utils/mock-factories'

const mockGetLandingPageContent = vi.fn()
const mockGetLandingViewer = vi.fn()

vi.mock('@/lib/content/queries', () => ({
  getLandingPageContent: () => mockGetLandingPageContent(),
}))
vi.mock('@/lib/auth/queries', () => ({
  getLandingViewer: () => mockGetLandingViewer(),
}))

function childrenOf(el: JSX.Element): JSX.Element[] {
  return ([] as unknown[]).concat(el.props.children).filter(Boolean) as JSX.Element[]
}

async function renderLayout() {
  const el = (await PublicLayout({ children: <main id="main-content" /> })) as JSX.Element
  const kids = childrenOf(el)
  return {
    root: el,
    header: kids.find((k) => k.type === Header)!,
    footer: kids.find((k) => k.type === Footer)!,
    kids,
  }
}

beforeEach(() => {
  vi.clearAllMocks()
  mockGetLandingPageContent.mockResolvedValue(
    createMockLandingPageContent({ contact: createMockContactContent({ privacyUrl: 'https://dxt.example/privacy' }) }),
  )
  mockGetLandingViewer.mockResolvedValue(null)
})

describe('PublicLayout', () => {
  it('wraps the page in the .dx root with the theme vars and font stack', async () => {
    const { root } = await renderLayout()
    expect(root.props.className).toBe('dx')
    expect(root.props.style).toMatchObject({
      '--dxt-primary': '#41b9d5',
      '--dx-font': 'var(--font-nunito), var(--font-noto-thai)',
    })
  })

  it('keeps the skip link first, then header, page, footer, then the portal', async () => {
    const { kids } = await renderLayout()
    expect(kids[0].type).toBe('a')
    expect(kids[0].props.href).toBe('#main-content')
    expect(kids.map((k) => k.type)).toEqual(['a', Header, 'main', Footer, 'div'])
  })

  it('renders #dx-portal as the last child inside .dx (tooltips and popovers take its tokens)', async () => {
    const { root, kids } = await renderLayout()
    const portal = kids[kids.length - 1]
    expect(root.props.className).toBe('dx')
    expect(portal.type).toBe('div')
    expect(portal.props.id).toBe('dx-portal')
    expect(portal.props.className).toBeUndefined()
    expect(portal.props.children).toBeUndefined()
  })

  it('fetches content and the user once each', async () => {
    await renderLayout()
    expect(mockGetLandingPageContent).toHaveBeenCalledTimes(1)
    expect(mockGetLandingViewer).toHaveBeenCalledTimes(1)
  })

  it('signed out: header is signed out and the footer has no Dashboard link', async () => {
    const { header, footer } = await renderLayout()
    expect(header.props.isAuthenticated).toBe(false)
    expect(footer.props.showAdminLink).toBe(false)
    expect(footer.props.signedIn).toBe(false)
    expect(footer.props.privacyUrl).toBe('https://dxt.example/privacy')
  })

  it.each([
    ['admin', true],
    ['super_admin', true],
    ['user', false],
    ['bogus', false],
    [undefined, false],
  ])('signed in with role %s: Dashboard link %s', async (role, expected) => {
    mockGetLandingViewer.mockResolvedValue({ id: 'u1', app_metadata: role ? { role } : {} })
    const { header, footer } = await renderLayout()
    expect(header.props.isAuthenticated).toBe(true)
    expect(footer.props.showAdminLink).toBe(expected)
    expect(footer.props.signedIn).toBe(true)
  })

  it('exports the charcoal theme colour for the browser chrome (<meta name="theme-color">)', () => {
    expect(viewport).toEqual({ themeColor: '#1b2329' })
  })
})
