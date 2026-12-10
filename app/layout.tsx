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
    default: 'LITMUS — Solana Flow Forensics & Live Visual Publishing',
    template: '%s — LITMUS',
  },
  description:
    'Separating organic Solana market conviction from wash-flow mirage. Cross-pool forensics, whale-vs-retail orderflow, holder divergence, live embeddable charts, and Solana Actions.',
  openGraph: {
    title: 'LITMUS — Solana Flow Forensics',
    description:
      'Live Solana wash-flow detection, holder divergence, exit slippage stress tests, and embeddable visual charts.',
    images: ['/api/og/pulse'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LITMUS — Solana Flow Forensics',
    images: ['/api/og/pulse'],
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
