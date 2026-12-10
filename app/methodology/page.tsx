import { BroadsheetFooter } from '@/src/components/BroadsheetFooter'
import { Masthead } from '@/src/components/Masthead'
import Link from 'next/link'

export default function MethodologyPage() {
  return (
    <div className="min-h-screen bg-[#F6F3EC]">
      <Masthead activePath="methodology" />

      <main className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-8">
        <section className="double-rule-top pt-6 space-y-3">
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[#5C5952]">
            Forensic Specification · v1.0
          </span>
          <h1 className="font-serif-display text-4xl font-bold text-[#141412]">
            How LITMUS Audits Solana Flow Integrity
          </h1>
          <p className="text-base leading-relaxed text-[#5C5952]">
            Raw DEX volume and 24-hour price candles routinely disguise circular wash trading, shallow
            order-book squeezes, and large-holder distribution into retail inflows. LITMUS cross-examines
            multi-pool microstructure, 30-day holder growth, size-bucketed swap tapes, and live Solana SPL
            mint state to score whether a market move rests on genuine breadth.
          </p>
        </section>

        <section className="broadsheet-card rounded-md p-6 space-y-4">
          <h2 className="font-serif-display text-2xl font-semibold text-[#141412]">
            1. Five Weighted Forensic Pillars (0–100)
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 text-sm">
            <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-4">
              <div className="font-mono-tabular text-xs font-bold uppercase text-[#141412]">
                25% · Breadth &amp; Wash Defense
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5952]">
                Measures volume-weighted transactions per unique wallet over 24 hours alongside the unique-wallet
                ratio and top-5 maker dominance across up to 300 recent trades. Ratios exceeding 15×–22× trades per
                wallet trigger heavy penalties.
              </p>
            </div>
            <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-4">
              <div className="font-mono-tabular text-xs font-bold uppercase text-[#141412]">
                25% · Holder Conviction Divergence
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5952]">
                Aligns 30-day daily price candles against daily holder counts to surface Accumulation, Stealth Base
                (holders growing during price pullbacks), Hollow Rallies, or Distribution. New launches (&lt;4 days)
                switch cleanly to 48h intraday discovery.
              </p>
            </div>
            <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-4">
              <div className="font-mono-tabular text-xs font-bold uppercase text-[#141412]">
                20% · Whale vs. Retail Tape
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5952]">
                Buckets every swap into Retail (&lt;$250), Active ($250–$2.5k), Shark ($2.5k–$25k), and Whale
                (&gt;$25k) tickets to expose divergence between large sellers and retail buyers.
              </p>
            </div>
            <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-4">
              <div className="font-mono-tabular text-xs font-bold uppercase text-[#141412]">
                15% · Multi-DEX Depth &amp; HHI
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5952]">
                Computes cross-venue Herfindahl-Hirschman concentration (HHI), 24h turnover stress, and simulated
                constant-product exit impact via{' '}
                <code className="font-mono-tabular text-[#141412]">
                  impact = size / (reserve / 2 + size)
                </code>
                .
              </p>
            </div>
            <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-4 sm:col-span-2">
              <div className="font-mono-tabular text-xs font-bold uppercase text-[#141412]">
                15% · Supply Concentration &amp; Live Solana RPC Verification
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5952]">
                Combines top-10 holder concentration, developer balance share, and CoinGecko GT security scores with
                direct Solana Mainnet <code className="font-mono-tabular">getAccountInfo</code> inspection of Mint
                and Freeze authorities.
              </p>
            </div>
          </div>
        </section>

        <section className="broadsheet-card rounded-md p-6 space-y-3">
          <h2 className="font-serif-display text-2xl font-semibold text-[#141412]">
            2. Verifiable Snapshots &amp; Live Publishing
          </h2>
          <p className="text-sm leading-relaxed text-[#5C5952]">
            Every token dossier generates a deterministic 12-hex SHA-256 fingerprint and an immutable SPL Memo
            string (<code className="font-mono-tabular text-[#141412]">LITMUS|v1|mint|score|regime|hash</code>).
            Writers can embed auto-refreshing widgets anywhere via <code className="font-mono-tabular">/embed/token/[mint]</code>,
            download high-resolution 1200×630 PNG tearsheets, or anchor/execute audits via Solana Actions at{' '}
            <code className="font-mono-tabular">/api/actions/audit/[mint]</code>.
          </p>
          <div className="pt-2">
            <Link
              href="/"
              className="inline-block rounded border border-[#141412] bg-[#141412] px-4 py-2 font-mono-tabular text-xs font-semibold text-[#FDFBF7]"
            >
              ← Explore Today&apos;s Live Mirage Map
            </Link>
          </div>
        </section>
      </main>

      <BroadsheetFooter />
    </div>
  )
}
