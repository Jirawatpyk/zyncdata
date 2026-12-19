import Link from 'next/link'
import type { FooterContent } from '@/lib/validations/content'
import DxtWordmark from './DxtWordmark'

export interface FooterProps {
  /** CMS footer copy (descriptor, sign-in help, links, privacy link text, copyright, contact email) */
  copy: Pick<
    FooterContent,
    | 'descriptor'
    | 'copyright'
    | 'contactEmail'
    | 'privacyLinkText'
    | 'signInHelp'
    | 'signInHelpNoEmail'
    | 'signInHelpLink'
    | 'links'
  >
  /** contact.privacyUrl: '' or an https URL; the privacy link shows only with both URL and link text */
  privacyUrl: string
  /** Signed in with an admin or super_admin role: show the small Dashboard link to /admin */
  showAdminLink?: boolean
}

/**
 * footer.links URLs are free text in the CMS schema: only same-site paths and http(s) URLs render
 * (never `//host`, `/\host`, `javascript:` and the like). Null = the link is skipped.
 */
function footerLinkHref(url: string): { href: string; internal: boolean } | null {
  const trimmed = url.trim()
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') || trimmed.startsWith('/\\') ? null : { href: trimmed, internal: true }
  }
  try {
    const { protocol } = new URL(trimmed)
    return protocol === 'https:' || protocol === 'http:' ? { href: trimmed, internal: false } : null
  } catch {
    return null
  }
}

/**
 * Landing footer (Server Component): wordmark + descriptor, sign-in help (contact email when set,
 * otherwise a link to the contact form), the CMS footer links, the optional privacy link, copyright
 * and the decorative arc.
 */
export default function Footer({ copy, privacyUrl, showAdminLink = false }: FooterProps) {
  const contactEmail = copy.contactEmail?.trim() ?? ''
  const showPrivacy = privacyUrl.trim() !== '' && copy.privacyLinkText.trim() !== ''
  const links = (copy.links ?? []).flatMap((link) => {
    const target = footerLinkHref(link.url)
    return target && link.label.trim() !== '' ? [{ label: link.label, ...target }] : []
  })

  return (
    <footer className="ftr">
      <svg
        className="farc"
        aria-hidden="true"
        width="260"
        height="130"
        viewBox="0 0 260 130"
        fill="none"
      >
        <path d="M15 130 A115 115 0 0 1 245 130" stroke="var(--p)" strokeWidth="18" strokeLinecap="round" />
      </svg>
      <div className="sec fsec">
        <span className="flock">
          <DxtWordmark role="img" aria-label="DxT" />
          <span className="fdesc">{copy.descriptor}</span>
        </span>
        <span className="copy">
          {contactEmail ? (
            <span className="fhelp">
              {copy.signInHelp}{' '}
              <a className="lnk flnk flnk-mail" href={`mailto:${contactEmail}`}>
                {contactEmail}
              </a>
            </span>
          ) : (
            <span className="fhelp">
              {copy.signInHelpNoEmail}{' '}
              <a className="lnk flnk" href="#contact">
                {copy.signInHelpLink}
              </a>
            </span>
          )}
          {links.map((link, i) =>
            link.internal ? (
              <Link key={`${i}-${link.href}`} className="lnk flnk flnk-dim" href={link.href} prefetch={false}>
                {link.label}
              </Link>
            ) : (
              <a
                key={`${i}-${link.href}`}
                className="lnk flnk flnk-dim"
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {link.label}
              </a>
            ),
          )}
          {showPrivacy && (
            <a className="lnk flnk flnk-dim" href={privacyUrl}>
              {copy.privacyLinkText}
            </a>
          )}
          {showAdminLink && (
            <Link className="lnk flnk flnk-dim" href="/admin" prefetch={false}>
              Dashboard
            </Link>
          )}
          <span>&copy; {copy.copyright}</span>
        </span>
      </div>
    </footer>
  )
}
