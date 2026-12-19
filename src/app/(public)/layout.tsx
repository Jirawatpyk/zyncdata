import Header from '@/components/layouts/Header'
import Footer from '@/components/layouts/Footer'
import { getLandingPageContent } from '@/lib/content/queries'
import { getLandingViewer } from '@/lib/auth/queries'
import { hasMinimumRole, type Role } from '@/lib/auth/guard'
import { getThemeCssVars, getThemeFontVar } from '@/lib/content/theme-provider'
import './landing.css'

export default async function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  // Both are React.cache()d, so page.tsx reuses these results within the same request. The viewer
  // is null until sign-in is complete (MFA included), so an aal1 session gets the signed-out shell.
  const [content, user] = await Promise.all([getLandingPageContent(), getLandingViewer()])
  const cssVars = getThemeCssVars(content.theme)
  const fontVar = getThemeFontVar(content.theme)
  const isAuthenticated = !!user
  const role = (user?.app_metadata?.role as Role | undefined) ?? 'user'
  const isAdmin = !!user && hasMinimumRole(role, 'admin')

  return (
    <div className="dx" style={{ ...cssVars, '--dx-font': fontVar } as React.CSSProperties}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-[100] focus:bg-background focus:p-4 focus:text-dxt-primary"
      >
        Skip to content
      </a>
      <Header isAuthenticated={isAuthenticated} copy={content.footer} />
      {children}
      <Footer copy={content.footer} privacyUrl={content.contact.privacyUrl} showAdminLink={isAdmin} />
    </div>
  )
}
