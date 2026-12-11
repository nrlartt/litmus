'use client'

import { fmtCompact, fmtPct, fmtPrice, fmtRatio, fmtUsd, shortAddr } from '@/src/lib/forensics/format'
import { isCoreSettlementMint, isRegulatedStableMint } from '@/src/lib/forensics/scoring'
import type { TokenDossier } from '@/src/lib/forensics/types'
import Link from 'next/link'
import { useState } from 'react'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'
import { DivergenceChart } from './charts/DivergenceChart'
import { LiquidityPanel } from './charts/LiquidityPanel'
import { OrderflowChart } from './charts/OrderflowChart'
import { SupplyPanel } from './charts/SupplyPanel'
import { PublishStudio } from './PublishStudio'
import { RegimeBadge } from './RegimeBadge'
import { ScoreGauge } from './ScoreGauge'

const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

export function TokenDossierView({ dossier }: { dossier: TokenDossier }) {
  const [copiedMint, setCopiedMint] = useState(false)

  function copyMint() {
    navigator.clipboard?.writeText(dossier.mint)
    setCopiedMint(true)
    setTimeout(() => setCopiedMint(false), 1500)
  }

  const comparePeer = dossier.mint === JUP_MINT ? BONK_MINT : JUP_MINT
  const comparePeerLabel = dossier.mint === JUP_MINT ? 'BONK' : 'JUP'

  const pillars: Array<{ label: string; score: number | null; detail: string }> = [
    {
      label: 'Breadth & Churn',
      score: dossier.subScores.breadth,
      detail: `${dossier.metrics.weightedTxsPerTrader.toFixed(1)}x txs/wallet`,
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
      detail: `${dossier.liquidity.poolCount} pools | HHI ${dossier.liquidity.hhi.toFixed(2)}`,
    },
    {
      label: 'Supply & Authority',
      score: dossier.subScores.supply,
      detail: dossier.onChain.verified ? `Slot #${dossier.onChain.slot}` : 'SPL Audited',
    },
  ]

  return (
    <main className="w-full space-y-6 px-4 py-8 sm:px-6 lg:px-8 xl:px-10">
      {/* Theme-Adaptive Executive Verdict Banner */}
      <section className="obsidian-panel rounded-lg p-5 sm:p-7">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center gap-3.5">
              {dossier.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={dossier.imageUrl}
                  alt={dossier.symbol}
                  className="h-12 w-12 rounded-full border border-[var(--panel-border)] object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#1E4D8C] text-sm font-bold text-white">
                  {dossier.symbol.slice(0, 3)}
                </div>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="font-serif-display text-3xl font-bold text-[var(--text-primary)] sm:text-4xl">
                    {dossier.symbol}
                  </h1>
                  <span className="text-base text-[var(--text-secondary)]">{dossier.name}</span>
                  <RegimeBadge regime={dossier.regime} />
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono-tabular text-xs text-[var(--text-secondary)]">
                  <button
                    type="button"
                    onClick={copyMint}
                    className="underline decoration-[var(--panel-border)] hover:text-[var(--text-primary)]"
                  >
                    {copiedMint ? 'Copied Mint!' : shortAddr(dossier.mint, 6, 6)}
                  </button>
                  <a
                    href={dossier.links.solscan}
                    target="_blank"
                    rel="noreferrer"
                    className="underline decoration-[var(--panel-border)] hover:text-[var(--text-primary)]"
                  >
                    Solscan ↗
                  </a>
                  <Link
                    href={`/compare?a=${dossier.mint}&b=${comparePeer}`}
                    className="rounded border border-[var(--panel-border)] bg-[var(--panel-inset)] px-2.5 py-0.5 font-semibold text-[var(--text-primary)] transition hover:border-[var(--text-primary)]"
                  >
                    Compare vs {comparePeerLabel} -&gt;
                  </Link>
                  <a
                    href="#publish-studio"
                    className="rounded border border-[var(--cobalt)]/35 bg-[var(--cobalt-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--cobalt)] transition hover:border-[var(--cobalt)]"
                  >
                    Solana Proof &amp; Blink ↓
                  </a>
                  {dossier.onChain.verified && (
                    <span className="rounded border border-[var(--emerald)]/30 bg-[var(--emerald-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--emerald)]">
                      RPC Verified | Slot #{dossier.onChain.slot?.toLocaleString('en-US')}
                    </span>
                  )}
                  {isCoreSettlementMint(dossier.mint) && (
                    <span className="rounded border border-[var(--cobalt)]/35 bg-[var(--cobalt-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--cobalt)]">
                      {isRegulatedStableMint(dossier.mint) ? 'Regulated Stablecoin' : 'Core Settlement Asset'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-baseline gap-4 pt-1">
              <span className="font-mono-tabular text-3xl font-extrabold text-[var(--text-primary)]">
                {fmtPrice(dossier.priceUsd)}
              </span>
              <span
                className={`font-mono-tabular text-sm font-bold ${
                  dossier.priceChange24h >= 0 ? 'text-[var(--emerald)]' : 'text-[var(--vermilion)]'
                }`}
              >
                {fmtPct(dossier.priceChange24h)} (24h)
              </span>
              <span className="font-mono-tabular text-xs text-[var(--text-secondary)]">
                MCap {fmtUsd(dossier.marketCapUsd)} | FDV {fmtUsd(dossier.fdvUsd)}
              </span>
            </div>

            <h2 className="font-serif-display text-xl font-semibold text-[var(--text-primary)] sm:text-2xl">
              {dossier.headline}
            </h2>
            <p className="max-w-3xl text-sm leading-relaxed text-[var(--text-secondary)]">{dossier.thesis}</p>
          </div>

          {/* Radial Integrity Score Gauge */}
          <div className="flex shrink-0 flex-col items-center justify-center rounded-lg border border-[var(--panel-border)] bg-[var(--panel-inset)] px-7 py-5">
            <ScoreGauge score={dossier.integrityScore} label="Integrity Index" size={162} />
            <span className="mt-2 font-mono-tabular text-[10px] text-[var(--text-secondary)]">
              Snapshot #{dossier.snapshotHash}
            </span>
          </div>
        </div>

        {/* 5 Forensic Pillar Cards */}
        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-[var(--panel-border)] pt-5 sm:grid-cols-5">
          {pillars.map(p => (
            <div key={p.label} className="rounded-md border border-[var(--panel-border)] bg-[var(--panel-inset)] p-3">
              <div className="flex items-baseline justify-between text-xs">
                <span className="font-semibold text-[var(--text-primary)]">{p.label}</span>
                <span className="font-mono-tabular font-bold text-[var(--text-primary)]">
                  {p.score !== null ? p.score : '--'}
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--panel-track)]">
                <div
                  className={`h-full ${
                    (p.score ?? 50) >= 65
                      ? 'bg-[#10B981]'
                      : (p.score ?? 50) >= 45
                        ? 'bg-[#F59E0B]'
                        : 'bg-[#EF4444]'
                  }`}
                  style={{ width: `${p.score ?? 0}%` }}
                />
              </div>
              <div className="font-mono-tabular mt-1.5 truncate text-[10px] text-[var(--text-secondary)]">
                {p.detail}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex justify-end">
          <CoinGeckoAttribution compact />
        </div>
      </section>

      {/* Multi-Timeframe Velocity Strip (5m -> 24h) */}
      {dossier.windows.length > 0 && (
        <section className="editorial-card rounded-lg p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono-tabular text-[10px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
                Live Flow Velocity
              </span>
              <h3 className="font-serif-display text-xl font-semibold text-[var(--text-primary)]">
                Buy/Sell Pressure Across Timeframes
              </h3>
            </div>
            <CoinGeckoAttribution compact />
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {dossier.windows.map(w => {
              const totalTx = Math.max(1, w.buys + w.sells)
              const buyPct = (w.buys / totalTx) * 100
              return (
                <div key={w.window} className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 font-mono-tabular text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold uppercase text-[var(--text-primary)]">{w.label}</span>
                    {w.priceChangePct !== null && (
                      <span className={w.priceChangePct >= 0 ? 'text-[var(--emerald)]' : 'text-[var(--vermilion)]'}>
                        {fmtPct(w.priceChangePct)}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 text-sm font-bold text-[var(--text-primary)]">{fmtUsd(w.volumeUsd)}</div>
                  <div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-[#C12E26]">
                    <div className="h-full bg-[#0E7650]" style={{ width: `${buyPct}%` }} />
                  </div>
                  <div className="mt-1.5 flex justify-between text-[10px] text-[var(--text-secondary)]">
                    <span>{fmtCompact(w.uniqueTraders)} traders</span>
                    <span>{fmtRatio(w.txsPerTrader)}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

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
          mint={dossier.mint}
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
