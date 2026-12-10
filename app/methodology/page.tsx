import { BroadsheetFooter } from '@/src/components/BroadsheetFooter'
import { CoinGeckoAttribution } from '@/src/components/CoinGeckoAttribution'
import { Masthead } from '@/src/components/Masthead'
import Link from 'next/link'

export default function MethodologyPage() {
  return (
    <div className="min-h-screen bg-[#F6F3EC]">
      <Masthead activePath="methodology" />

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-8">
        <section className="double-rule-top pt-6 space-y-3">
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[#5C5952]">
            Scoring Specification | v2.0
          </span>
          <h1 className="font-serif-display text-4xl font-bold text-[#141412]">
            How LITMUS Audits Solana Liquidity &amp; Flow Integrity
          </h1>
          <p className="text-base leading-relaxed text-[#5C5952]">
            Headline DEX volume and 24-hour price changes often conceal circular wash trading, shallow
            orderbooks, and whale selling into retail inflows. LITMUS cross-checks pool breadth,
            30-day holder expansion, size-tiered swap tapes, multi-timeframe velocity, and Solana RPC
            mint controls to score whether price action has durable market support.
          </p>
        </section>

        <section className="broadsheet-card rounded-md p-6 space-y-4">
          <h2 className="font-serif-display text-2xl font-semibold text-[#141412]">
            1. Five Weighted Scoring Pillars (0 to 100)
          </h2>
          <div className="grid gap-4 text-sm sm:grid-cols-2">
            <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-4">
              <div className="font-mono-tabular text-xs font-bold uppercase text-[#141412]">
                25% | Breadth &amp; Churn Defense
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5952]">
                Computes volume-weighted transactions per unique trader over 24 hours alongside the unique-wallet
                ratio across up to 300 recent swaps. Elevated repeat churn flags mirage turnover risk.
              </p>
            </div>
            <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-4">
              <div className="font-mono-tabular text-xs font-bold uppercase text-[#141412]">
                25% | Holder Conviction Divergence
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5952]">
                Matches 30-day daily price candles against daily holder counts in Dual Axis or Base-100 view to
                separate Accumulation and Stealth Bases from Hollow Rallies. Launches under 4 days switch cleanly
                to 48h intraday discovery.
              </p>
            </div>
            <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-4">
              <div className="font-mono-tabular text-xs font-bold uppercase text-[#141412]">
                20% | Whale vs. Retail Swap Tape
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5952]">
                Groups recent swaps into Retail (&lt;$250), Active ($250 to $2.5k), Shark ($2.5k to $25k), and
                Whale (&gt;$25k) tickets to highlight divergence between large and small participants.
              </p>
            </div>
            <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-4">
              <div className="font-mono-tabular text-xs font-bold uppercase text-[#141412]">
                15% | Multi-DEX Depth &amp; Exit Stress
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5952]">
                Measures cross-DEX liquidity concentration (HHI) and constant-product exit slippage via{' '}
                <code className="font-mono-tabular text-[#141412]">
                  impact = size / (reserve / 2 + size)
                </code>
                .
              </p>
            </div>
            <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-4 sm:col-span-2">
              <div className="font-mono-tabular text-xs font-bold uppercase text-[#141412]">
                15% | Supply &amp; Live Solana RPC Verification
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5952]">
                Combines top-10 concentration, developer share, and security ratings with direct Solana Mainnet{' '}
                <code className="font-mono-tabular">getAccountInfo</code> checks on Mint and Freeze authorities.
              </p>
            </div>
          </div>
        </section>

        <section className="broadsheet-card rounded-md p-6 space-y-3">
          <h2 className="font-serif-display text-2xl font-semibold text-[#141412]">
            2. Compare Arena, Wallet Exposure Check &amp; On-Chain Proofs
          </h2>
          <p className="text-sm leading-relaxed text-[#5C5952]">
            <Link href="/compare" className="underline font-semibold text-[#141412]">
              Head-to-Head Compare
            </Link>{' '}
            scores any two SPL tokens side by side with a 1200x630 PNG battle card.{' '}
            <Link href="/wallet" className="underline font-semibold text-[#141412]">
              Wallet Check
            </Link>{' '}
            audits live Solana wallet balances to calculate exact wash-risk exposure and full-position exit slippage.
            Every dossier also generates a SHA-256 hash stampable via SPL Memo or Solana Actions at{' '}
            <code className="font-mono-tabular text-[#141412]">/api/actions/audit/[mint]</code>.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <Link
              href="/"
              className="inline-block rounded border border-[#141412] bg-[#141412] px-4 py-2 font-mono-tabular text-xs font-semibold text-[#FDFBF7]"
            >
              &lt;- Open Today&apos;s Solana Desk
            </Link>
            <CoinGeckoAttribution />
          </div>
        </section>
      </main>

      <BroadsheetFooter />
    </div>
  )
}
