'use client'

import { fmtPct, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import type { WireEdition } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { MirageMap } from './charts/MirageMap'
import { MacroBand } from './MacroBand'
import { PoolLedger } from './PoolLedger'

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

export function WireDesk({ edition }: { edition: WireEdition }) {
  const [activeTab, setActiveTab] = useState<'all' | 'organic' | 'mirage' | 'rwa'>('all')

  const mapPools = useMemo(() => {
    if (activeTab === 'rwa') return edition.rwaPools
    if (activeTab === 'organic')
      return edition.pools.filter(p => p.regime === 'ORGANIC_CONVICTION')
    if (activeTab === 'mirage')
      return edition.pools.filter(
        p => p.regime === 'MIRAGE_WASH_RISK' || p.regime === 'THIN_BOOK_PUMP',
      )
    return edition.pools
  }, [edition, activeTab])

  const topTrending = edition.pools.find(p => p.category === 'trending')
  const topRwa = edition.rwaPools[0]

  const totalVol = Math.max(1, edition.summary.totalAuditedVolume24h)
  const orgPct = (edition.summary.organicVolumeUsd / totalVol) * 100
  const crdPct = (edition.summary.crowdedVolumeUsd / totalVol) * 100
  const mirPct = (edition.summary.mirageVolumeUsd / totalVol) * 100

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-8">
      {/* Asymmetric Editorial Broadsheet Lead */}
      <section className="double-rule-top pt-6">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left Story Column (7 cols) */}
          <div className="space-y-4 lg:col-span-7">
            <div className="font-mono-tabular flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-[#0E7650]">
              <span>Today&apos;s Solana Audit</span>
              <span className="text-[#DDD7CA]">|</span>
              <span className="text-[#5C5952]">{edition.pools.length} Active Pools</span>
              <span className="text-[#DDD7CA]">|</span>
              <span className="text-[#5C5952]">{edition.rwaPools.length} Tokenized Stocks</span>
            </div>

            <h1 className="font-serif-display text-3xl font-bold leading-[1.1] tracking-tight text-[#141412] sm:text-5xl">
              {edition.summary.headline}
            </h1>

            <p className="text-base leading-relaxed text-[#5C5952] sm:text-lg">
              {edition.summary.subhead}
            </p>

            {/* Quick Workflows */}
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                href={`/token/${JUP_MINT}`}
                className="rounded border border-[#141412] bg-[#FDFBF7] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[#141412] transition hover:bg-[#141412] hover:text-[#FDFBF7]"
              >
                Audit JUP -&gt;
              </Link>
              <Link
                href={`/compare?a=${JUP_MINT}&b=${BONK_MINT}`}
                className="rounded border border-[#141412] bg-[#141412] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[#FDFBF7] transition hover:bg-[#2a2a26]"
              >
                Compare JUP vs BONK -&gt;
              </Link>
              <Link
                href="/wallet"
                className="rounded border border-[#1E4D8C] bg-[#E8EFF8] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[#1E4D8C] transition hover:bg-[#1E4D8C] hover:text-white"
              >
                Scan Wallet Exposure -&gt;
              </Link>
              {topTrending && (
                <Link
                  href={`/token/${topTrending.mint}`}
                  className="rounded border border-[#DDD7CA] bg-[#FDFBF7] px-3 py-1.5 font-mono-tabular text-xs font-medium text-[#141412] hover:border-[#141412]"
                >
                  Trending: {topTrending.symbol}
                </Link>
              )}
              {topRwa && (
                <Link
                  href={`/token/${topRwa.mint}`}
                  className="rounded border border-[#0E7650]/50 bg-[#E4F3EC] px-3 py-1.5 font-mono-tabular text-xs font-semibold text-[#0E7650] hover:bg-[#0E7650] hover:text-white"
                >
                  RWA: {topRwa.symbol}
                </Link>
              )}
            </div>
          </div>

          {/* Right Live Volume Quality Card (5 cols) */}
          <div className="broadsheet-card rounded-md p-5 lg:col-span-5 space-y-4">
            <div className="flex items-baseline justify-between border-b border-[#DDD7CA] pb-2.5">
              <div>
                <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[#5C5952]">
                  24h Audited Turnover Breakdown
                </span>
                <div className="font-mono-tabular text-3xl font-extrabold text-[#141412]">
                  {fmtUsd(edition.summary.totalAuditedVolume24h)}
                </div>
              </div>
              <a
                href="/api/og/wire"
                download="litmus-solana-wire.png"
                className="rounded border border-[#DDD7CA] bg-[#F6F3EC] px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-[#141412] hover:border-[#141412]"
              >
                Share Card PNG ↓
              </a>
            </div>

            {/* Horizontal Quality Split Bar */}
            <div>
              <div className="flex h-5 w-full overflow-hidden rounded border border-[#DDD7CA] bg-[#F6F3EC]">
                <div
                  style={{ width: `${Math.max(1.5, orgPct)}%` }}
                  className="bg-[#0E7650]"
                  title={`Organic: ${fmtUsd(edition.summary.organicVolumeUsd)}`}
                />
                <div
                  style={{ width: `${Math.max(1.5, crdPct)}%` }}
                  className="bg-[#B5680A]"
                  title={`Crowded: ${fmtUsd(edition.summary.crowdedVolumeUsd)}`}
                />
                <div
                  style={{ width: `${Math.max(1.5, mirPct)}%` }}
                  className="bg-[#C12E26]"
                  title={`Mirage / Thin: ${fmtUsd(edition.summary.mirageVolumeUsd)}`}
                />
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-2 font-mono-tabular text-xs">
                <div>
                  <span className="flex items-center gap-1 text-[10px] uppercase text-[#0E7650]">
                    <span className="h-2 w-2 rounded-sm bg-[#0E7650]" /> Organic
                  </span>
                  <strong className="text-[#141412]">{fmtUsd(edition.summary.organicVolumeUsd)}</strong>
                  <div className="text-[10px] text-[#5C5952]">{fmtPct(orgPct, false)}</div>
                </div>
                <div>
                  <span className="flex items-center gap-1 text-[10px] uppercase text-[#B5680A]">
                    <span className="h-2 w-2 rounded-sm bg-[#B5680A]" /> Crowded
                  </span>
                  <strong className="text-[#141412]">{fmtUsd(edition.summary.crowdedVolumeUsd)}</strong>
                  <div className="text-[10px] text-[#5C5952]">{fmtPct(crdPct, false)}</div>
                </div>
                <div>
                  <span className="flex items-center gap-1 text-[10px] uppercase text-[#C12E26]">
                    <span className="h-2 w-2 rounded-sm bg-[#C12E26]" /> Mirage / Thin
                  </span>
                  <strong className="text-[#141412]">{fmtUsd(edition.summary.mirageVolumeUsd)}</strong>
                  <div className="text-[10px] text-[#5C5952]">{fmtPct(mirPct, false)}</div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[#DDD7CA] pt-3 font-mono-tabular text-xs">
              <div>
                <span className="block text-[10px] uppercase text-[#5C5952]">Flagged Venues</span>
                <strong className="text-base text-[#C12E26]">{edition.summary.mirageAlertCount} / {edition.pools.length}</strong>
              </div>
              <div>
                <span className="block text-[10px] uppercase text-[#5C5952]">Median Churn</span>
                <strong className="text-base text-[#141412]">{fmtRatio(edition.summary.medianTxsPerTrader)} / wallet</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Spot Dispersion Map */}
      <MirageMap pools={mapPools} />

      {/* Sortable Pool Screener */}
      <PoolLedger
        pools={edition.pools}
        rwaPools={edition.rwaPools}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      {/* Institutional Treasuries + Sector Flows */}
      <MacroBand treasury={edition.treasury} categories={edition.categories} />
    </main>
  )
}
