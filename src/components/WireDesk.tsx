'use client'

import { fmtCompact, fmtPct, fmtPrice, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import type { PoolSignal, WireEdition } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { MirageMap } from './charts/MirageMap'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { MacroBand } from './MacroBand'
import { PoolLedger } from './PoolLedger'

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

function SpotlightCard({
  kicker,
  accentColor,
  pool,
  metricLabel,
  metricValue,
}: {
  kicker: string
  accentColor: 'emerald' | 'vermilion' | 'cobalt'
  pool: PoolSignal
  metricLabel: string
  metricValue: string
}) {
  const borderCls =
    accentColor === 'emerald'
      ? 'border-t-[3px] border-t-[#0E7650]'
      : accentColor === 'vermilion'
        ? 'border-t-[3px] border-t-[#C12E26]'
        : 'border-t-[3px] border-t-[#1E4D8C]'

  const kickerCls =
    accentColor === 'emerald'
      ? 'text-[#0E7650]'
      : accentColor === 'vermilion'
        ? 'text-[#C12E26]'
        : 'text-[#1E4D8C]'

  return (
    <Link
      href={`/token/${pool.mint}`}
      className={`editorial-card group rounded-md p-4 transition hover:-translate-y-0.5 hover:border-[#111210]/40 ${borderCls}`}
    >
      <div className="flex items-center justify-between">
        <span className={`font-mono-tabular text-[10px] font-bold uppercase tracking-widest ${kickerCls}`}>
          {kicker}
        </span>
        <span className="font-mono-tabular rounded bg-[#F5F3EE] px-2 py-0.5 text-[11px] font-bold text-[#111210]">
          Score {pool.quickScore}/100
        </span>
      </div>

      <div className="mt-2.5 flex items-baseline justify-between gap-2">
        <div className="truncate">
          <span className="font-serif-display text-2xl font-bold text-[#111210] group-hover:underline">
            {pool.symbol}
          </span>
          <span className="ml-2 text-xs text-[#5C5952]">{pool.name}</span>
        </div>
        <span className="font-mono-tabular shrink-0 text-sm font-semibold text-[#111210]">
          {fmtPrice(pool.priceUsd)}
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-[#E2DDD2]/70 pt-2.5 font-mono-tabular text-xs">
        <div>
          <span className="text-[#5C5952]">{metricLabel}: </span>
          <strong className="text-[#111210]">{metricValue}</strong>
        </div>
        <span className="text-[#5C5952]">Vol {fmtUsd(pool.volume24h)}</span>
      </div>
    </Link>
  )
}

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

  const topOrganic = useMemo(
    () =>
      [...edition.pools]
        .filter(p => p.regime === 'ORGANIC_CONVICTION')
        .sort((a, b) => b.volume24h - a.volume24h)[0] ?? null,
    [edition.pools],
  )
  const topMirage = useMemo(
    () =>
      [...edition.pools]
        .filter(p => p.regime === 'MIRAGE_WASH_RISK' || p.regime === 'THIN_BOOK_PUMP')
        .sort((a, b) => b.volume24h - a.volume24h)[0] ?? null,
    [edition.pools],
  )
  const topRwa = edition.rwaPools[0] ?? null

  const totalVol = Math.max(1, edition.summary.totalAuditedVolume24h)
  const orgPct = (edition.summary.organicVolumeUsd / totalVol) * 100
  const crdPct = (edition.summary.crowdedVolumeUsd / totalVol) * 100
  const mirPct = (edition.summary.mirageVolumeUsd / totalVol) * 100

  return (
    <main className="mx-auto max-w-7xl space-y-7 px-4 py-8 sm:px-8">
      {/* Asymmetric Editorial Lead + Obsidian Quality Monitor */}
      <section className="grid gap-6 lg:grid-cols-12 lg:items-stretch">
        <div className="double-rule-top flex flex-col justify-between pt-5 lg:col-span-7">
          <div className="space-y-4">
            <div className="font-mono-tabular flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-[#0E7650]">
              <span>Solana Spot Market Audit</span>
              <span className="text-[#D4CFC2]">|</span>
              <span className="text-[#5C5952]">{edition.pools.length} Audited Pools</span>
              <span className="text-[#D4CFC2]">|</span>
              <span className="text-[#5C5952]">{edition.rwaPools.length} Tokenized Equities</span>
            </div>

            <h1 className="font-serif-display text-4xl font-bold leading-[1.06] tracking-[-0.025em] text-[#111210] sm:text-5xl">
              {edition.summary.headline}
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-[#5C5952] sm:text-lg">
              {edition.summary.subhead}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-6">
            <Link
              href={`/compare?a=${JUP_MINT}&b=${BONK_MINT}`}
              className="rounded-md border border-[#101211] bg-[#101211] px-4 py-2 font-mono-tabular text-xs font-semibold text-[#F5F3EE] transition hover:bg-[#252926]"
            >
              Compare JUP vs BONK -&gt;
            </Link>
            <Link
              href="/wallet"
              className="rounded-md border border-[#1E4D8C]/40 bg-white px-4 py-2 font-mono-tabular text-xs font-semibold text-[#1E4D8C] shadow-xs transition hover:border-[#1E4D8C] hover:bg-[#E8EFF8]"
            >
              Scan Wallet Exposure -&gt;
            </Link>
            <Link
              href={`/token/${JUP_MINT}`}
              className="rounded-md border border-[#E2DDD2] bg-white px-3.5 py-2 font-mono-tabular text-xs font-semibold text-[#111210] shadow-xs transition hover:border-[#111210]"
            >
              Audit JUP
            </Link>
            <Link
              href="/docs"
              className="rounded-md border border-[#E2DDD2] bg-white px-3.5 py-2 font-mono-tabular text-xs font-medium text-[#5C5952] transition hover:border-[#111210] hover:text-[#111210]"
            >
              API &amp; Embeds
            </Link>
          </div>
        </div>

        {/* Obsidian Volume Quality Panel */}
        <div className="obsidian-panel flex flex-col justify-between rounded-lg p-5 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between border-b border-[#2A2F2C] pb-3">
              <div>
                <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[#9C988E]">
                  24h Audited Turnover
                </span>
                <div className="font-mono-tabular mt-0.5 text-3xl font-extrabold tracking-tight text-[#F5F3EE]">
                  {fmtUsd(edition.summary.totalAuditedVolume24h)}
                </div>
              </div>
              <a
                href="/api/og/wire"
                download="litmus-solana-wire.png"
                className="rounded border border-[#2A2F2C] bg-[#171A18] px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-[#E5E2DA] transition hover:border-[#5C5952] hover:text-white"
              >
                Share PNG ↓
              </a>
            </div>

            <div>
              <div className="flex h-3.5 w-full overflow-hidden rounded bg-[#1D201E]">
                <div
                  style={{ width: `${Math.max(1.5, orgPct)}%` }}
                  className="bg-[#10B981]"
                  title={`Organic: ${fmtUsd(edition.summary.organicVolumeUsd)}`}
                />
                <div
                  style={{ width: `${Math.max(1.5, crdPct)}%` }}
                  className="bg-[#F59E0B]"
                  title={`Crowded: ${fmtUsd(edition.summary.crowdedVolumeUsd)}`}
                />
                <div
                  style={{ width: `${Math.max(1.5, mirPct)}%` }}
                  className="bg-[#EF4444]"
                  title={`Mirage / Thin: ${fmtUsd(edition.summary.mirageVolumeUsd)}`}
                />
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 font-mono-tabular text-xs">
                <div>
                  <span className="flex items-center gap-1.5 text-[10px] uppercase text-[#34D399]">
                    <span className="h-2 w-2 rounded-sm bg-[#10B981]" /> Organic
                  </span>
                  <strong className="text-[#F5F3EE]">{fmtUsd(edition.summary.organicVolumeUsd)}</strong>
                  <div className="text-[10px] text-[#9C988E]">{fmtPct(orgPct, false)}</div>
                </div>
                <div>
                  <span className="flex items-center gap-1.5 text-[10px] uppercase text-[#FBBF24]">
                    <span className="h-2 w-2 rounded-sm bg-[#F59E0B]" /> Crowded
                  </span>
                  <strong className="text-[#F5F3EE]">{fmtUsd(edition.summary.crowdedVolumeUsd)}</strong>
                  <div className="text-[10px] text-[#9C988E]">{fmtPct(crdPct, false)}</div>
                </div>
                <div>
                  <span className="flex items-center gap-1.5 text-[10px] uppercase text-[#F87171]">
                    <span className="h-2 w-2 rounded-sm bg-[#EF4444]" /> Mirage / Thin
                  </span>
                  <strong className="text-[#F5F3EE]">{fmtUsd(edition.summary.mirageVolumeUsd)}</strong>
                  <div className="text-[10px] text-[#9C988E]">{fmtPct(mirPct, false)}</div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-end justify-between border-t border-[#2A2F2C] pt-3.5 font-mono-tabular text-xs">
            <div className="flex gap-6">
              <div>
                <span className="block text-[10px] uppercase text-[#9C988E]">Flagged Pools</span>
                <strong className="text-base text-[#F87171]">
                  {edition.summary.mirageAlertCount} / {edition.pools.length}
                </strong>
              </div>
              <div>
                <span className="block text-[10px] uppercase text-[#9C988E]">Median Churn</span>
                <strong className="text-base text-[#F5F3EE]">
                  {fmtRatio(edition.summary.medianTxsPerTrader)} / wallet
                </strong>
              </div>
            </div>
            <CoinGeckoAttribution compact inverted />
          </div>
        </div>
      </section>

      {/* 3 Spotlight Cards: Live Tape Highlights */}
      <section className="grid gap-4 md:grid-cols-3">
        {topOrganic && (
          <SpotlightCard
            kicker="Cleanest Organic Flow"
            accentColor="emerald"
            pool={topOrganic}
            metricLabel="Unique Traders"
            metricValue={fmtCompact(topOrganic.uniqueTraders24h)}
          />
        )}
        {topMirage && (
          <SpotlightCard
            kicker="Highest Churn Flag"
            accentColor="vermilion"
            pool={topMirage}
            metricLabel="Txs / Wallet"
            metricValue={fmtRatio(topMirage.txsPerTrader)}
          />
        )}
        {topRwa && (
          <SpotlightCard
            kicker="Top Tokenized Equity (RWA)"
            accentColor="cobalt"
            pool={topRwa}
            metricLabel="Liquidity"
            metricValue={fmtUsd(topRwa.reserveUsd)}
          />
        )}
      </section>

      {/* Interactive Spot Dispersion Map */}
      <MirageMap pools={mapPools} />

      {/* Sortable & Filterable Screener */}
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
