'use client'

import { fmtPct, fmtPrice, fmtUsd, shortAddr } from '@/src/lib/forensics/format'
import type { TokenDossier } from '@/src/lib/forensics/types'
import { useState } from 'react'
import { DivergenceChart } from './charts/DivergenceChart'
import { LiquidityPanel } from './charts/LiquidityPanel'
import { OrderflowChart } from './charts/OrderflowChart'
import { SupplyPanel } from './charts/SupplyPanel'
import { PublishStudio } from './PublishStudio'
import { RegimeBadge } from './RegimeBadge'

export function TokenDossierView({ dossier }: { dossier: TokenDossier }) {
  const [copiedMint, setCopiedMint] = useState(false)

  function copyMint() {
    navigator.clipboard?.writeText(dossier.mint)
    setCopiedMint(true)
    setTimeout(() => setCopiedMint(false), 1500)
  }

  const pillars: Array<{ label: string; score: number | null; detail: string }> = [
    {
      label: 'Breadth & Churn',
      score: dossier.subScores.breadth,
      detail: `${dossier.metrics.weightedTxsPerTrader.toFixed(1)}× txs/wallet`,
    },
    {
      label: 'Holder Conviction',
      score: dossier.subScores.conviction,
      detail: dossier.divergence.label,
    },
    {
      label: 'Orderflow Tape',
      score: dossier.subScores.orderflow,
      detail: `Net ${fmtUsd(dossier.orderflow.netFlowUsd)}`,
    },
    {
      label: 'Liquidity & Exit',
      score: dossier.subScores.liquidity,
      detail: `${dossier.liquidity.poolCount} pools · HHI ${dossier.liquidity.hhi.toFixed(2)}`,
    },
    {
      label: 'Supply & Authority',
      score: dossier.subScores.supply,
      detail: dossier.onChain.verified ? `Slot #${dossier.onChain.slot}` : 'SPL Audited',
    },
  ]

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-8">
      {/* Verdict Masthead */}
      <section className="double-rule-top broadsheet-card rounded-md p-5 sm:p-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              {dossier.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={dossier.imageUrl}
                  alt={dossier.symbol}
                  className="h-11 w-11 rounded-full border border-[#DDD7CA] object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E8EFF8] text-sm font-bold text-[#1E4D8C]">
                  {dossier.symbol.slice(0, 3)}
                </div>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-serif-display text-3xl font-bold text-[#141412]">
                    {dossier.symbol}
                  </h1>
                  <span className="text-base text-[#5C5952]">{dossier.name}</span>
                  <RegimeBadge regime={dossier.regime} />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 font-mono-tabular text-xs text-[#5C5952]">
                  <button
                    type="button"
                    onClick={copyMint}
                    className="hover:text-[#141412] underline decoration-[#DDD7CA]"
                  >
                    {copiedMint ? 'Copied Mint!' : shortAddr(dossier.mint, 6, 6)}
                  </button>
                  <a
                    href={dossier.links.solscan}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-[#141412] underline decoration-[#DDD7CA]"
                  >
                    Solscan ↗
                  </a>
                  {dossier.onChain.verified && (
                    <span className="rounded bg-[#E4F3EC] px-2 py-0.5 text-[11px] font-semibold text-[#0E7650]">
                      RPC Verified · Slot #{dossier.onChain.slot?.toLocaleString('en-US')}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-baseline gap-4 pt-1">
              <span className="font-mono-tabular text-3xl font-bold text-[#141412]">
                {fmtPrice(dossier.priceUsd)}
              </span>
              <span
                className={`font-mono-tabular text-sm font-bold ${
                  dossier.priceChange24h >= 0 ? 'text-[#0E7650]' : 'text-[#C12E26]'
                }`}
              >
                {fmtPct(dossier.priceChange24h)} (24h)
              </span>
              <span className="font-mono-tabular text-xs text-[#5C5952]">
                MCap {fmtUsd(dossier.marketCapUsd)} · FDV {fmtUsd(dossier.fdvUsd)}
              </span>
            </div>

            <h2 className="font-serif-display text-xl font-semibold text-[#141412]">
              {dossier.headline}
            </h2>
            <p className="max-w-3xl text-sm leading-relaxed text-[#5C5952]">{dossier.thesis}</p>
          </div>

          {/* Big Score Dial Card */}
          <div className="flex shrink-0 flex-col items-center justify-center rounded-md border-2 border-[#141412] bg-[#F6F3EC] px-8 py-6 text-center">
            <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[#5C5952]">
              Integrity Index
            </span>
            <div className="font-mono-tabular mt-1 text-6xl font-extrabold text-[#141412]">
              {dossier.integrityScore}
            </div>
            <span className="font-mono-tabular text-xs text-[#5C5952]">OUT OF 100</span>
            <span className="mt-2 font-mono-tabular text-[10px] text-[#5C5952]">
              #{dossier.snapshotHash}
            </span>
          </div>
        </div>

        {/* 5 Forensic Pillar Bars */}
        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[#DDD7CA] pt-4 sm:grid-cols-5">
          {pillars.map(p => (
            <div key={p.label} className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-3">
              <div className="flex items-baseline justify-between text-xs">
                <span className="font-semibold text-[#141412]">{p.label}</span>
                <span className="font-mono-tabular font-bold text-[#141412]">
                  {p.score !== null ? p.score : '—'}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-[#DDD7CA]">
                <div
                  className={`h-full ${
                    (p.score ?? 50) >= 65
                      ? 'bg-[#0E7650]'
                      : (p.score ?? 50) >= 45
                        ? 'bg-[#B5680A]'
                        : 'bg-[#C12E26]'
                  }`}
                  style={{ width: `${p.score ?? 0}%` }}
                />
              </div>
              <div className="font-mono-tabular mt-1.5 truncate text-[10px] text-[#5C5952]">
                {p.detail}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Primary Charts Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        <DivergenceChart
          symbol={dossier.symbol}
          mode={dossier.divergence.mode}
          priceChangePct={dossier.divergence.priceChangePct}
          holderChangePct={dossier.divergence.holderChangePct}
          divergenceSpreadPct={dossier.divergence.divergenceSpreadPct}
          label={dossier.divergence.label}
          points={dossier.divergence.points}
        />

        <OrderflowChart
          sampleSize={dossier.orderflow.sampleSize}
          uniqueWallets={dossier.orderflow.uniqueWallets}
          uniqueWalletRatio={dossier.orderflow.uniqueWalletRatio}
          top5WalletVolumeSharePct={dossier.orderflow.top5WalletVolumeSharePct}
          anomalousCount={dossier.orderflow.anomalousCount}
          totalBuyUsd={dossier.orderflow.totalBuyUsd}
          totalSellUsd={dossier.orderflow.totalSellUsd}
          netFlowUsd={dossier.orderflow.netFlowUsd}
          summaryLine={dossier.orderflow.summaryLine}
          cohorts={dossier.orderflow.cohorts}
          recentNotable={dossier.orderflow.recentNotable}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <LiquidityPanel
          totalReserveUsd={dossier.totalReserveUsd}
          totalVolume24h={dossier.totalVolume24h}
          poolCount={dossier.liquidity.poolCount}
          dexCount={dossier.liquidity.dexCount}
          hhi={dossier.liquidity.hhi}
          turnover24h={dossier.liquidity.turnover24h}
          venues={dossier.liquidity.venues}
          topPools={dossier.liquidity.topPools}
        />

        <SupplyPanel
          holderCount={dossier.supply.holderCount}
          top10Pct={dossier.supply.top10Pct}
          pct11to20={dossier.supply.pct11to20}
          pct21to40={dossier.supply.pct21to40}
          restPct={dossier.supply.restPct}
          devHoldingPct={dossier.supply.devHoldingPct}
          gtScore={dossier.supply.gtScore}
          onChain={dossier.onChain}
          topHolders={dossier.supply.topHolders}
        />
      </div>

      {/* Live Publish, Iframe Embed & Solana Proof Studio */}
      <PublishStudio dossier={dossier} />
    </main>
  )
}
