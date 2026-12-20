import Link from 'next/link'
import type { FooterContent } from '@/lib/validations/content'
import { Button } from '@/components/ui/button'
import { dxButton } from '@/app/(public)/_components/dx-button'
import { SYSTEMS_SECTION_ID } from '@/app/(public)/_components/landing-ids'
import DxtWordmark from './DxtWordmark'

/**
 * The auth pill: shadcn Button (dxInverse, asChild around the link), white on the charcoal. Tighter
 * on phones so the nav fits at 320 (15px text below 380). Signed out it goes to the sign-in page;
 * signed in it is "Your systems", to the Systems section (#systems), where the cards open them.
 */
const AUTH_PILL = dxButton({
  variant: 'dxInverse',
  className: 'prs ml-0.5 px-2.5 text-[15px] min-[380px]:text-base min-[420px]:px-3 sm:ml-2 sm:px-6',
})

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
            <Button asChild className={AUTH_PILL}>
              <a href={`#${SYSTEMS_SECTION_ID}`}>{copy.nav.mySystems}</a>
            </Button>
          ) : (
            <Button asChild className={AUTH_PILL}>
              <Link href="/auth/login" prefetch={false}>
                {copy.nav.signIn}
              </Link>
            </Button>
          )}
        </nav>
      </div>
    </header>
  )
}
