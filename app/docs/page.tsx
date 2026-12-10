import { BroadsheetFooter } from '@/src/components/BroadsheetFooter'
import { CoinGeckoAttribution } from '@/src/components/CoinGeckoAttribution'
import { DocsPlayground } from '@/src/components/DocsPlayground'
import { Masthead } from '@/src/components/Masthead'
import type { Metadata } from 'next'
import Link from 'next/link'

export const metadata: Metadata = {
  title: 'API, Embeds & Solana Actions Docs',
  description:
    'REST JSON endpoints, embeddable iframe widgets, 1200x630 OpenGraph PNG cards, and Solana Actions documentation for LITMUS.',
}

const REST_ENDPOINTS = [
  {
    method: 'GET',
    path: '/api/wire',
    cache: 's-maxage=60',
    desc: 'Returns Today\'s Desk summary, up to 32 audited Solana spot pools, 12 tokenized stock pools, SOL corporate treasuries, and 24h sector flows.',
  },
  {
    method: 'GET',
    path: '/api/token/[mint]',
    cache: 's-maxage=45',
    desc: 'Returns a complete 5-pillar TokenDossier, 5m-24h velocity snapshots, 30d holder divergence, swap tape cohorts, exit slippage, and Solana RPC mint authority checks.',
  },
  {
    method: 'GET',
    path: '/api/wallet/[address]',
    cache: 's-maxage=45',
    desc: 'Audits any Solana wallet\'s SPL holdings for wash-churn risk, portfolio quality score (0-100), and full-position constant-product exit slippage.',
  },
  {
    method: 'GET',
    path: '/api/search?q=[query]',
    cache: 's-maxage=30',
    desc: 'Resolves symbols or SPL mint addresses across live Solana pools sorted by 24h USD volume.',
  },
  {
    method: 'POST',
    path: '/api/attest/verify',
    cache: 'no-store',
    desc: 'Accepts { signature, cluster } and verifies a confirmed SPL Memo LITMUS|v1|... attestation against Solana RPC.',
  },
]

const OG_ROUTES = [
  {
    path: '/api/og/wire',
    params: 'none',
    desc: '1200x630 PNG summarizing daily Organic vs. Crowded vs. Mirage turnover.',
  },
  {
    path: '/api/og/token/[mint]',
    params: 'theme=paper | dark',
    desc: '1200x630 token audit tearsheet with Integrity Score, 4 headline metrics, and an inline SVG price sparkline.',
  },
  {
    path: '/api/og/compare',
    params: 'a=[mintA]&b=[mintB]',
    desc: '1200x630 Head-to-Head Battle Card comparing two tokens with [WIN] indicators.',
  },
  {
    path: '/api/og/wallet/[address]',
    params: 'none',
    desc: '1200x630 Wallet Exposure summary showing Portfolio Score, Mirage Risk %, and top 3 positions.',
  },
]

export default function DocsPage() {
  return (
    <div className="min-h-screen">
      <Masthead activePath="docs" />

      <main className="w-full px-4 py-10 sm:px-6 lg:px-8 xl:px-10">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Sticky Table of Contents */}
          <aside className="lg:col-span-3 xl:col-span-2">
            <div className="editorial-card sticky top-6 rounded-lg p-4 space-y-3 text-xs">
              <div className="font-mono-tabular text-[10px] font-bold uppercase tracking-widest text-[var(--text-secondary)]">
                Documentation
              </div>
              <nav className="flex flex-col gap-2 font-medium text-[var(--text-secondary)]">
                <a href="#overview" className="hover:text-[var(--text-primary)]">
                  1. Overview &amp; Attribution
                </a>
                <a href="#rest-api" className="hover:text-[var(--text-primary)]">
                  2. JSON REST Endpoints
                </a>
                <a href="#og-cards" className="hover:text-[var(--text-primary)]">
                  3. Shareable 1200x630 PNGs
                </a>
                <a href="#embeds" className="hover:text-[var(--text-primary)]">
                  4. Live Writer Embeds
                </a>
                <a href="#actions" className="hover:text-[var(--text-primary)]">
                  5. Solana Actions &amp; Memos
                </a>
                <a href="#playground" className="font-semibold text-[#0E7650] hover:underline">
                  6. Interactive Console
                </a>
              </nav>
              <div className="border-t border-[var(--border-hairline)] pt-3">
                <Link
                  href="/methodology"
                  className="font-mono-tabular text-[11px] font-semibold text-[#1E4D8C] underline"
                >
                  Scoring Formula Spec -&gt;
                </Link>
              </div>
            </div>
          </aside>

          {/* Main Documentation Body */}
          <div className="space-y-8 lg:col-span-9 xl:col-span-10">
            <section id="overview" className="double-rule-top pt-5 space-y-3">
              <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[#0E7650]">
                Developer &amp; Publisher Reference
              </span>
              <h1 className="font-serif-display text-4xl font-bold text-[var(--text-primary)]">
                LITMUS API, Embeds &amp; Solana Blinks
              </h1>
              <p className="max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                Every chart, tearsheet PNG, and integrity metric in LITMUS is exposed over clean JSON
                and HTTP routes so writers, researchers, and Solana wallets can embed or compose live
                market audits directly.
              </p>
              <CoinGeckoAttribution />
            </section>

            {/* Section 2: REST Endpoints */}
            <section id="rest-api" className="editorial-card rounded-lg p-5 space-y-4">
              <h2 className="font-serif-display text-2xl font-semibold text-[var(--text-primary)]">
                2. JSON REST Endpoints
              </h2>
              <div className="divide-y divide-[var(--border-hairline)]">
                {REST_ENDPOINTS.map(ep => (
                  <div key={ep.path} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-mono-tabular text-xs">
                        <span className="rounded bg-[#101211] px-2 py-0.5 font-bold text-[#F5F3EE]">
                          {ep.method}
                        </span>
                        <code className="font-bold text-[var(--text-primary)]">{ep.path}</code>
                      </div>
                      <span className="font-mono-tabular text-[11px] text-[var(--text-secondary)]">{ep.cache}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{ep.desc}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Section 3: Dynamic PNG Cards */}
            <section id="og-cards" className="editorial-card rounded-lg p-5 space-y-4">
              <h2 className="font-serif-display text-2xl font-semibold text-[var(--text-primary)]">
                3. Dynamic 1200x630 OpenGraph PNGs
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {OG_ROUTES.map(og => (
                  <div key={og.path} className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5 space-y-1.5">
                    <code className="font-mono-tabular block text-xs font-bold text-[var(--text-primary)]">
                      {og.path}
                    </code>
                    <div className="font-mono-tabular text-[10px] text-[#1E4D8C]">
                      Query: {og.params}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{og.desc}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Section 4: Live Embeds */}
            <section id="embeds" className="editorial-card rounded-lg p-5 space-y-3">
              <h2 className="font-serif-display text-2xl font-semibold text-[var(--text-primary)]">
                4. Auto-Refreshing Writer Embeds
              </h2>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                Routes under <code className="font-mono-tabular text-[var(--text-primary)]">/embed/*</code> ship
                with <code className="font-mono-tabular text-[var(--text-primary)]">frame-ancestors *</code> so
                they load inside Substack, Ghost, Mirror, or Notion.
              </p>
              <pre className="overflow-x-auto rounded-md border border-[#2A2F2C] bg-[#101211] p-4 font-mono-tabular text-[11px] text-[#E5E2DA]">
{`<iframe
  src="https://your-host/embed/token/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN?chart=divergence&theme=paper"
  width="100%"
  height="380"
  style="border:1px solid #E2DDD2;border-radius:8px;overflow:hidden;"
  loading="lazy"
></iframe>`}
              </pre>
            </section>

            {/* Section 5: Solana Actions */}
            <section id="actions" className="editorial-card rounded-lg p-5 space-y-3">
              <h2 className="font-serif-display text-2xl font-semibold text-[var(--text-primary)]">
                5. Solana Actions (Blinks) &amp; SPL Memo Format
              </h2>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)] sm:text-sm">
                Every audit snapshot compiles into a deterministic memo payload posted on-chain via{' '}
                <code className="font-mono-tabular text-[var(--text-primary)]">@solana/spl-memo</code> and exposed at{' '}
                <code className="font-mono-tabular text-[var(--text-primary)]">/actions.json</code> and{' '}
                <code className="font-mono-tabular text-[var(--text-primary)]">/api/actions/audit/[mint]</code>{' '}
                with Solana Action v2.2 CORS headers.
              </p>
              <pre className="overflow-x-auto rounded-md border border-[#2A2F2C] bg-[#101211] p-3.5 font-mono-tabular text-[11px] text-[#34D399]">
                LITMUS|v1|&lt;mint8&gt;|&lt;score&gt;|&lt;REGIME_ID&gt;|&lt;sha256_12&gt;
              </pre>
            </section>

            {/* Section 6: Interactive Playground */}
            <section id="playground">
              <DocsPlayground />
            </section>
          </div>
        </div>
      </main>

      <BroadsheetFooter />
    </div>
  )
}
