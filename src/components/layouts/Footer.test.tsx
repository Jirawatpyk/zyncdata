import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import Footer, { type FooterProps } from '@/components/layouts/Footer'
import { FOOTER_COPY_DEFAULTS } from '@/lib/validations/content'

const baseCopy: FooterProps['copy'] = {
  descriptor: FOOTER_COPY_DEFAULTS.descriptor,
  copyright: '2026 DxT Corporation Co., Ltd.',
  contactEmail: 'help@dxt.example',
  privacyLinkText: 'Privacy policy',
  signInHelp: FOOTER_COPY_DEFAULTS.signInHelp,
  signInHelpNoEmail: FOOTER_COPY_DEFAULTS.signInHelpNoEmail,
  signInHelpLink: FOOTER_COPY_DEFAULTS.signInHelpLink,
  links: [],
}

function renderFooter(props: Partial<Omit<FooterProps, 'copy'>> & { copy?: Partial<FooterProps['copy']> } = {}) {
  const { copy, ...rest } = props
  return render(
    <Footer copy={{ ...baseCopy, ...copy }} privacyUrl="https://dxt.example/privacy" {...rest} />,
  )
}

describe('Footer', () => {
  it('renders a contentinfo landmark with the wordmark and descriptor', () => {
    renderFooter()
    expect(screen.getByRole('contentinfo')).toHaveClass('ftr')
    expect(screen.getByRole('img', { name: 'DxT' })).toBeInTheDocument()
    expect(screen.getByText('Smart Platform & Solutions')).toBeInTheDocument()
  })

  it('renders the copyright with ©', () => {
    renderFooter()
    expect(screen.getByText('© 2026 DxT Corporation Co., Ltd.')).toBeInTheDocument()
  })

  it('draws no decorative arc (nothing reaches past the footer edge)', () => {
    const { container } = renderFooter()
    expect(container.querySelector('.farc')).toBeNull()
  })

  it('signed in: no sign-in help line, the rest stays', () => {
    renderFooter({ signedIn: true })
    expect(screen.getByRole('contentinfo')).not.toHaveTextContent('Trouble signing in')
    expect(screen.queryByRole('link', { name: 'help@dxt.example' })).not.toBeInTheDocument()
    expect(screen.getByText('© 2026 DxT Corporation Co., Ltd.')).toBeInTheDocument()
  })

  it('signed out (default): the sign-in help line shows', () => {
    renderFooter({ signedIn: false })
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Trouble signing in')
  })

  describe('sign-in help', () => {
    it('with a contact email: signInHelp + mailto link', () => {
      renderFooter()
      expect(screen.getByText(/Trouble signing in\? Email/)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'help@dxt.example' })).toHaveAttribute(
        'href',
        'mailto:help@dxt.example',
      )
      expect(screen.queryByRole('link', { name: 'Send us a message' })).not.toBeInTheDocument()
    })

    it('without a contact email: signInHelpNoEmail + signInHelpLink to #contact', () => {
      renderFooter({ copy: { contactEmail: undefined } })
      expect(screen.getByText(/Trouble signing in\?/)).toBeInTheDocument()
      expect(screen.queryByText(/Trouble signing in\? Email/)).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Send us a message' })).toHaveAttribute('href', '#contact')
      expect(screen.queryByRole('link', { name: /@/ })).not.toBeInTheDocument()
    })

    it('treats a blank contact email as unset', () => {
      renderFooter({ copy: { contactEmail: '  ' } })
      expect(screen.getByRole('link', { name: 'Send us a message' })).toBeInTheDocument()
    })
  })

  describe('privacy link', () => {
    it('shows when both contact.privacyUrl and footer.privacyLinkText are set', () => {
      renderFooter()
      expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
        'href',
        'https://dxt.example/privacy',
      )
    })

    it('is hidden while the privacy URL is empty', () => {
      renderFooter({ privacyUrl: '' })
      expect(screen.queryByRole('link', { name: 'Privacy policy' })).not.toBeInTheDocument()
    })

    it('is hidden while the privacy link text is empty', () => {
      renderFooter({ copy: { privacyLinkText: '' } })
      expect(screen.queryByRole('link', { name: /privacy/i })).not.toBeInTheDocument()
    })
  })

  describe('CMS footer links', () => {
    it('renders none with the seed (empty list)', () => {
      renderFooter({ privacyUrl: '' })
      expect(screen.queryAllByRole('link', { name: /privacy|terms|status/i })).toHaveLength(0)
    })

    it('renders internal paths in-app and external links in a new tab, before the privacy link', () => {
      renderFooter({
        copy: {
          links: [
            { label: 'Terms', url: '/terms' },
            { label: 'Status page', url: 'https://status.dxt.example' },
          ],
        },
      })
      const terms = screen.getByRole('link', { name: 'Terms' })
      expect(terms).toHaveAttribute('href', '/terms')
      expect(terms).not.toHaveAttribute('target')
      expect(terms).toHaveClass('lnk', 'flnk', 'flnk-dim')

      const status = screen.getByRole('link', { name: 'Status page' })
      expect(status).toHaveAttribute('href', 'https://status.dxt.example')
      expect(status).toHaveAttribute('target', '_blank')
      expect(status).toHaveAttribute('rel', 'noopener noreferrer')
      expect(status).toHaveClass('lnk', 'flnk', 'flnk-dim')

      // Same order as the admin preview: CMS links first, then the privacy link
      const privacy = screen.getByRole('link', { name: 'Privacy policy' })
      expect(terms.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(status.compareDocumentPosition(privacy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('skips links whose URL is not a safe same-site path or https (the CMS link rule)', () => {
      renderFooter({
        copy: {
          links: [
            { label: 'Script', url: 'javascript:alert(1)' },
            { label: 'Proto relative', url: '//evil.example' },
            { label: 'Backslash', url: '/\\evil.example' },
            { label: 'Data', url: 'data:text/html,hi' },
            { label: 'Relative', url: 'terms' },
            { label: 'Plain http', url: 'http://dxt.example/help' },
            { label: 'Tab trick', url: '/\t/evil.example' },
            { label: 'Newline trick', url: '/\n/evil.example' },
            { label: 'Safe', url: 'https://dxt.example/help' },
            { label: 'Path', url: '/help' },
          ],
        },
      })
      for (const name of ['Script', 'Proto relative', 'Backslash', 'Data', 'Relative', 'Plain http', 'Tab trick', 'Newline trick']) {
        expect(screen.queryByText(name)).not.toBeInTheDocument()
      }
      expect(screen.getByRole('link', { name: 'Safe' })).toHaveAttribute('href', 'https://dxt.example/help')
      expect(screen.getByRole('link', { name: 'Path' })).toHaveAttribute('href', '/help')
    })

    it('keeps same-site paths with Thai characters or encoded spaces (rendered percent-encoded)', () => {
      renderFooter({
        copy: {
          links: [
            { label: 'Policy', url: '/นโยบาย' },
            { label: 'Doc', url: '/docs/a%20b.pdf' },
          ],
        },
      })
      expect(screen.getByRole('link', { name: 'Policy' })).toHaveAttribute('href', '/%E0%B8%99%E0%B9%82%E0%B8%A2%E0%B8%9A%E0%B8%B2%E0%B8%A2')
      expect(screen.getByRole('link', { name: 'Doc' })).toHaveAttribute('href', '/docs/a%20b.pdf')
    })
  })

  describe('admin Dashboard link', () => {
    it('is absent by default (signed out or non-admin)', () => {
      renderFooter()
      expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument()
    })

    it('links to /admin when showAdminLink is set', () => {
      renderFooter({ showAdminLink: true })
      expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/admin')
    })
  })
})
