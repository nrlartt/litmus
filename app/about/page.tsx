import { BroadsheetFooter } from '@/src/components/BroadsheetFooter'
import { CoinGeckoAttribution } from '@/src/components/CoinGeckoAttribution'
import { Masthead } from '@/src/components/Masthead'
import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'About LITMUS',
  description:
    'Why headline DEX volume misleads traders, how LITMUS measures real participation on Solana, and who uses the desk.',
}

export default function AboutPage() {
  const failureModes = [
    {
      num: '01',
      title: 'Recirculated Wash Churn',
      accent: 'border-t-[#C12E26]',
      tagColor: 'text-[#C12E26]',
      body: 'A pool posting $40M in daily volume looks liquid on a surface tracker until you count the wallets behind it. When a handful of automated addresses trade back and forth 30 to 100 times per wallet, headline turnover is theater rather than demand.',
    },
    {
      num: '02',
      title: 'Thin-Book Price Squeezes',
      accent: 'border-t-[#B5680A]',
      tagColor: 'text-[#B5680A]',
      body: 'Pairs trading above 25x daily turnover against sub-$100K liquidity pools move violently on tiny tickets. Modeling constant-product exit impact before entering exposes whether a $50K sell clears cleanly or collapses the bid.',
    },
    {
      num: '03',
      title: 'Stealth Buying vs. Hollow Rallies',
      accent: 'border-t-[#0E7650]',
      tagColor: 'text-[#0E7650]',
      body: 'Comparing 30-day holder growth against price candles separates real wallet expansion from low-participation pumps. When holders climb during a drawdown or large tickets absorb retail selling, the tape tells a clearer story than candles alone.',
    },
  ]

  const audiences = [
    {
      role: 'Solana Spot Traders',
      summary:
        'Check pool churn, exit slippage across Meteora, Raydium, and Orca, and live Mint/Freeze authorities in one view before sizing a trade.',
      href: '/',
      cta: "Open Today's Desk ->",
    },
    {
      role: 'Writers & Research Editors',
      summary:
        'Drop auto-refreshing iframe charts, 1200x630 Paper or Terminal Dark tearsheets, and head-to-head battle cards directly into posts and threads.',
      href: '/compare',
      cta: 'Open Compare Arena ->',
    },
    {
      role: 'Portfolio & Risk Analysts',
      summary:
        'Connect Phantom/Solflare or paste any wallet address to measure wash-churn concentration and full-position liquidation slippage across SPL holdings.',
      href: '/wallet',
      cta: 'Open Wallet Check ->',
    },
  ]

  return (
    <div className="min-h-screen">
      <Masthead activePath="about" />

      <main className="w-full space-y-10 px-4 py-10 sm:px-6 lg:px-8 xl:px-10">
        {/* Hero Manifesto */}
        <section className="double-rule-top grid gap-8 pt-6 lg:grid-cols-12 lg:items-end">
          <div className="space-y-4 lg:col-span-8">
            <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[#0E7650]">
              About LITMUS | Editorial Note
            </span>
            <h1 className="font-serif-display text-4xl font-bold leading-[1.08] tracking-[-0.025em] text-[var(--text-primary)] sm:text-5xl">
              Volume is easy to manufacture. Real market breadth is harder.
            </h1>
            <p className="max-w-3xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              Most crypto screeners rank tokens by 24-hour dollar turnover. On fast, low-fee chains
              like Solana, a handful of wallets can print tens of millions in volume over lunch.
              LITMUS exists to answer a more useful question: who is actually trading, how deep is the
              real book, and what breaks when someone tries to exit?
            </p>
          </div>

          <div className="obsidian-panel rounded-lg p-5 lg:col-span-4 space-y-3">
            <div className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
              Operating Standards
            </div>
            <ul className="space-y-2 text-xs text-[var(--text-primary)]">
              <li className="flex items-start gap-2">
                <span className="font-mono-tabular text-[var(--emerald)]">01</span>
                <span>100% live CoinGecko market, pool, holder, and trade tape feeds. Zero fabricated numbers.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-mono-tabular text-[var(--emerald)]">02</span>
                <span>Direct Solana Mainnet RPC mint and authority verification on every token dossier.</span>
              </li>
              <li className="flex items-start gap-2">
                <span className="font-mono-tabular text-[var(--emerald)]">03</span>
                <span>Reproducible math and cryptographic SHA-256 audit digests stampable on Solana.</span>
              </li>
            </ul>
            <div className="border-t border-[var(--panel-border)] pt-2.5">
              <CoinGeckoAttribution />
            </div>
          </div>
        </section>

        {/* Three Structural Flaws */}
        <section className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-[var(--border-hairline)] pb-2">
            <h2 className="font-serif-display text-2xl font-semibold text-[var(--text-primary)]">
              What Raw Rankings Miss
            </h2>
            <Link
              href="/methodology"
              className="font-mono-tabular text-xs font-semibold text-[#1E4D8C] underline"
            >
              Read Scoring Math -&gt;
            </Link>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {failureModes.map(item => (
              <article
                key={item.num}
                className={`editorial-card rounded-lg border-t-[3px] p-5 space-y-2.5 ${item.accent}`}
              >
                <span className={`font-mono-tabular text-xs font-bold ${item.tagColor}`}>
                  {item.num}
                </span>
                <h3 className="font-serif-display text-xl font-bold text-[var(--text-primary)]">
                  {item.title}
                </h3>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Audience Grid */}
        <section className="space-y-4">
          <div className="border-b border-[var(--border-hairline)] pb-2">
            <h2 className="font-serif-display text-2xl font-semibold text-[var(--text-primary)]">
              Built for Repeat Market Work
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {audiences.map(a => (
              <div key={a.role} className="editorial-card flex flex-col justify-between rounded-lg p-5 space-y-4">
                <div className="space-y-2">
                  <h3 className="font-serif-display text-xl font-bold text-[var(--text-primary)]">{a.role}</h3>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">{a.summary}</p>
                </div>
                <Link
                  href={a.href}
                  className="inline-block font-mono-tabular text-xs font-bold text-[var(--text-primary)] underline decoration-[var(--border-hairline)] hover:decoration-[var(--text-primary)]"
                >
                  {a.cta}
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* CTA Banner */}
        <section className="obsidian-panel rounded-lg p-6 sm:p-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <h2 className="font-serif-display text-2xl font-bold text-[var(--text-primary)]">
              Inspect the live market or integrate LITMUS feeds
            </h2>
            <p className="text-xs text-[var(--text-secondary)] sm:text-sm">
              Explore JSON endpoints, embeddable charts, dynamic OpenGraph PNGs, and Solana Actions documentation.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              href="/docs"
              className="rounded-md bg-[var(--btn-primary-bg)] px-4 py-2 font-mono-tabular text-xs font-bold text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
            >
              Read API Docs -&gt;
            </Link>
            <Link
              href="/"
              className="rounded-md border border-[var(--panel-border)] bg-[var(--panel-inset)] px-4 py-2 font-mono-tabular text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--text-primary)]"
            >
              Go to Desk
            </Link>
          </div>
        </section>
      </main>

      <BroadsheetFooter />
    </div>
  )
}
