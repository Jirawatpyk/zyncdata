import Link from 'next/link'
import type { FooterContent } from '@/lib/validations/content'
import DxtWordmark from './DxtWordmark'

export interface HeaderProps {
  isAuthenticated: boolean
  /** CMS copy: footer.descriptor (shown beside the wordmark) and footer.nav */
  copy: Pick<FooterContent, 'descriptor' | 'nav'>
}

/**
 * Landing header (Server Component): sticky dark bar with the DxT lockup, the Systems/Contact
 * jump links and the pill auth link. Below 380px the jump links become 44px icon links whose
 * visually hidden label (.nl) stays their accessible name (landing.css `.ni`/`.navl` rules).
 */
export default function Header({ isAuthenticated, copy }: HeaderProps) {
  return (
    <header className="hdr">
      <div className="sec hdr-in">
        <a href="#top" aria-label={`DxT ${copy.descriptor} - Home`} className="brand">
          <span className="lock">
            <DxtWordmark aria-hidden="true" />
            <span className="desc">{copy.descriptor}</span>
          </span>
        </a>
        <nav aria-label="Main" className="hnav">
          <a className="navl" href="#systems">
            <svg
              className="ni"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect width="7" height="7" x="3" y="3" rx="1" />
              <rect width="7" height="7" x="14" y="3" rx="1" />
              <rect width="7" height="7" x="14" y="14" rx="1" />
              <rect width="7" height="7" x="3" y="14" rx="1" />
            </svg>
            <span className="nl">{copy.nav.systems}</span>
          </a>
          <a className="navl" href="#contact">
            <svg
              className="ni"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect width="20" height="16" x="2" y="4" rx="2" />
              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
            </svg>
            <span className="nl">{copy.nav.contact}</span>
          </a>
          {isAuthenticated ? (
            <a className="sib prs" href="#your-systems">
              {copy.nav.mySystems}
            </a>
          ) : (
            <Link className="sib prs" href="/auth/login" prefetch={false}>
              {copy.nav.signIn}
            </Link>
          )}
        </nav>
      </div>
    </header>
  )
}
