import type { Metadata } from 'next'
import localFont from 'next/font/local'
import './globals.css'

// Self-hosted variable fonts (see src/app/fonts/README.md): a build never fetches Google Fonts.
// Landing weights: 600/700 body and links, 800 headings, 900 the hero H1
const nunito = localFont({
  src: './fonts/nunito-latin-var.woff2',
  weight: '200 1000',
  variable: '--font-nunito',
})

const inter = localFont({
  src: './fonts/inter-latin-var.woff2',
  weight: '100 900',
  variable: '--font-inter',
  preload: false,
})

// Open Sans tops out at 800
const openSans = localFont({
  src: './fonts/open-sans-latin-var.woff2',
  weight: '300 800',
  variable: '--font-open-sans',
  preload: false,
})

// Thai fallback for all three theme fonts (see getThemeFontVar); loaded only when Thai text renders
const notoSansThai = localFont({
  src: './fonts/noto-sans-thai-thai-var.woff2',
  weight: '100 900',
  variable: '--font-noto-thai',
  preload: false,
  declarations: [{ prop: 'unicode-range', value: 'U+02D7, U+0303, U+0331, U+0E01-0E5B, U+200C-200D, U+25CC' }],
})

export const metadata: Metadata = {
  title: 'zyncdata',
  description: 'DxT AI Enterprise Access Management Platform',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${nunito.variable} ${inter.variable} ${openSans.variable} ${notoSansThai.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  )
}
