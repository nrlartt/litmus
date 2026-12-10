import type { Metadata } from 'next'
import { JetBrains_Mono, Newsreader, Plus_Jakarta_Sans } from 'next/font/google'
import './globals.css'

const serif = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
})

const sans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
})

const mono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
})

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: {
    default: 'LITMUS | Solana Flow Integrity & Visual Market Wire',
    template: '%s | LITMUS',
  },
  description:
    'Audit real Solana liquidity vs. wash churn, compare any two SPL tokens head-to-head, scan Solana wallet exposure, and publish live embeddable market graphics.',
  openGraph: {
    title: 'LITMUS | Solana Market Wire',
    description:
      'Live Solana wash-flow detection, holder divergence, wallet risk scanning, and embeddable charts.',
    images: ['/api/og/wire'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LITMUS | Solana Market Wire',
    images: ['/api/og/wire'],
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body className="min-h-screen bg-[#F6F3EC] text-[#141412] antialiased selection:bg-[#141412] selection:text-[#F6F3EC]">
        {children}
      </body>
    </html>
  )
}
