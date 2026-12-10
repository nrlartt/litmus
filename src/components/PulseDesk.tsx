'use client'

import { fmtPct, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import type { PulseEdition } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { MirageMap } from './charts/MirageMap'
import { MacroBand } from './MacroBand'
import { PoolLedger } from './PoolLedger'

const FEATURED_BENCHMARKS = [
  { label: 'Audit JUP', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { label: 'Audit BONK', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
]

export function PulseDesk({ edition }: { edition: PulseEdition }) {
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

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-8">
      {/* Front-Page Editorial Lead */}
      <section className="double-rule-top pt-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl space-y-3">
            <div className="font-mono-tabular flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-[#0E7650]">
              <span>Live On-Chain Audit</span>
              <span className="text-[#DDD7CA]">•</span>
              <span className="text-[#5C5952]">{edition.pools.length} Spot Hubs</span>
              <span className="text-[#DDD7CA]">•</span>
              <span className="text-[#5C5952]">{edition.rwaPools.length} Tokenized Equities</span>
            </div>
            <h1 className="font-serif-display text-3xl font-bold leading-tight tracking-tight text-[#141412] sm:text-5xl">
              {edition.summary.headline}
            </h1>
            <p className="text-base leading-relaxed text-[#5C5952] sm:text-lg">
              {edition.summary.subhead}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {FEATURED_BENCHMARKS.map(b => (
              <Link
                key={b.mint}
                href={`/token/${b.mint}`}
                className="rounded border border-[#141412] bg-[#FDFBF7] px-3.5 py-2 font-mono-tabular text-xs font-semibold text-[#141412] transition hover:bg-[#141412] hover:text-[#FDFBF7]"
              >
                {b.label} →
              </Link>
            ))}
            {topTrending && (
              <Link
                href={`/token/${topTrending.mint}`}
                className="rounded border border-[#1E4D8C] bg-[#E8EFF8] px-3.5 py-2 font-mono-tabular text-xs font-semibold text-[#1E4D8C] transition hover:bg-[#1E4D8C] hover:text-white"
              >
                Trending: {topTrending.symbol} →
              </Link>
            )}
            {topRwa && (
              <Link
                href={`/token/${topRwa.mint}`}
                className="rounded border border-[#0E7650] bg-[#E4F3EC] px-3.5 py-2 font-mono-tabular text-xs font-semibold text-[#0E7650] transition hover:bg-[#0E7650] hover:text-white"
              >
                RWA: {topRwa.symbol} →
              </Link>
            )}
          </div>
        </div>

        {/* 4 Broadsheet KPI Callouts */}
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="broadsheet-card rounded-md p-4">
            <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#5C5952]">
              Audited 24h Volume
            </span>
            <div className="font-mono-tabular mt-1 text-2xl font-bold text-[#141412] sm:text-3xl">
              {fmtUsd(edition.summary.totalAuditedVolume24h)}
            </div>
            <div className="mt-1 text-xs text-[#5C5952]">Across active Solana DEX pools</div>
          </div>

          <div className="broadsheet-card rounded-md border-l-4 border-l-[#0E7650] p-4">
            <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#0E7650]">
              Organic Volume Share
            </span>
            <div className="font-mono-tabular mt-1 text-2xl font-bold text-[#0E7650] sm:text-3xl">
              {fmtPct(edition.summary.organicVolumeSharePct, false)}
            </div>
            <div className="mt-1 text-xs text-[#5C5952]">
              {edition.summary.organicCount} organic conviction pools
            </div>
          </div>

          <div className="broadsheet-card rounded-md border-l-4 border-l-[#C12E26] p-4">
            <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#C12E26]">
              Mirage &amp; Thin Alerts
            </span>
            <div className="font-mono-tabular mt-1 text-2xl font-bold text-[#C12E26] sm:text-3xl">
              {edition.summary.mirageAlertCount}
            </div>
            <div className="mt-1 text-xs text-[#5C5952]">High churn or shallow liquidity flags</div>
          </div>

          <div className="broadsheet-card rounded-md p-4">
            <span className="font-mono-tabular text-[11px] uppercase tracking-wider text-[#5C5952]">
              Median Trades / Wallet
            </span>
            <div className="font-mono-tabular mt-1 text-2xl font-bold text-[#141412] sm:text-3xl">
              {fmtRatio(edition.summary.medianTxsPerTrader)}
            </div>
            <div className="mt-1 text-xs text-[#5C5952]">24h transactions per unique signer</div>
          </div>
        </div>
      </section>

      {/* Exhibit 01: Interactive Mirage Map */}
      <MirageMap pools={mapPools} />

      {/* Exhibit 02: Sortable Screener */}
      <PoolLedger
        pools={edition.pools}
        rwaPools={edition.rwaPools}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      {/* Exhibits 03 & 04: Corporate Treasuries + Category Flows */}
      <MacroBand treasury={edition.treasury} categories={edition.categories} />
    </main>
  )
}
