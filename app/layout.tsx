import { ThemeProvider } from '@/src/components/ThemeProvider'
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
    default: 'LITMUS | Solana Flow Integrity & Liquidity Verifier',
    template: '%s | LITMUS',
  },
  description:
    'Check any Solana token or wallet for fake volume, wash-bot churn, whale orderflow, and exact exit slippage powered by CoinGecko & Solana RPC.',
  openGraph: {
    title: 'LITMUS | Solana Flow Integrity & Liquidity Verifier',
    description:
      'Live Solana wash-flow detection, holder divergence, wallet exposure check, and embeddable charts.',
    images: ['/api/og/wire'],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LITMUS | Solana Flow Integrity & Liquidity Verifier',
    images: ['/api/og/wire'],
  },
}

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('litmus-theme');if(t==='dark'||t==='light'){document.documentElement.dataset.theme=t;}else{document.documentElement.dataset.theme='light';}}catch(e){document.documentElement.dataset.theme='light';}})();`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
      className={`${serif.variable} ${sans.variable} ${mono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased selection:bg-[#101211] selection:text-[#F5F3EE]">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  )
}
