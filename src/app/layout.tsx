import type { Metadata } from 'next'
import { Nunito, Inter, Open_Sans, Noto_Sans_Thai } from 'next/font/google'
import './globals.css'

// Landing weights: 600/700 body and links, 800 headings, 900 the hero H1
const nunito = Nunito({
  subsets: ['latin'],
  weight: ['400', '600', '700', '800', '900'],
  variable: '--font-nunito',
})

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '600', '700', '800', '900'],
  variable: '--font-inter',
  preload: false,
})

// Open Sans tops out at 800
const openSans = Open_Sans({
  subsets: ['latin'],
  weight: ['400', '600', '700', '800'],
  variable: '--font-open-sans',
  preload: false,
})

// Thai fallback for all three theme fonts (see getThemeFontVar); loaded only when Thai text renders
const notoSansThai = Noto_Sans_Thai({
  subsets: ['thai'],
  weight: ['400', '600', '700', '800', '900'],
  variable: '--font-noto-thai',
  preload: false,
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
