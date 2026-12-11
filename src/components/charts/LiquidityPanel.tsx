'use client'

import { fmtCompact, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import { constantProductImpactPct, formatDexLabel } from '@/src/lib/forensics/scoring'
import type { LiquidityVenue } from '@/src/lib/forensics/types'
import { useState } from 'react'

const VENUE_COLORS = ['#0E7650', '#1E4D8C', '#B5680A', '#5C5952', '#8B3A3A']

interface LiquidityPanelProps {
  totalReserveUsd: number
  totalVolume24h: number
  poolCount: number
  dexCount: number
  hhi: number
  turnover24h: number
  venues: LiquidityVenue[]
  topPools: Array<{
    address: string
    name: string
    dexId: string
    reserveUsd: number
    volume24h: number
    txsPerTrader: number
    uniqueTraders24h: number
  }>
}

export function LiquidityPanel({
  totalReserveUsd,
  totalVolume24h,
  poolCount,
  dexCount,
  hhi,
  turnover24h,
  venues,
  topPools,
}: LiquidityPanelProps) {
  const [exitSizeUsd, setExitSizeUsd] = useState(50_000)

  const primaryReserve = topPools[0]?.reserveUsd ?? totalReserveUsd
  const primaryImpact = constantProductImpactPct(exitSizeUsd, primaryReserve)
  const aggregatedImpact = constantProductImpactPct(exitSizeUsd, totalReserveUsd)

  return (
    <div className="editorial-card rounded-lg p-4 sm:p-5">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
            Venue Dispersion &amp; Exit Stress
          </span>
          <h3 className="font-serif-display text-xl font-semibold text-[var(--text-primary)]">
            Multi-DEX Depth &amp; Slippage Simulator
          </h3>
        </div>
        <div className="font-mono-tabular flex flex-wrap gap-2 text-xs">
          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1">
            Reserve <strong>{fmtUsd(totalReserveUsd)}</strong>
          </span>
          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1">
            Vol/Liq <strong>{fmtRatio(turnover24h)}</strong>
          </span>
          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1">
            HHI <strong>{hhi.toFixed(2)}</strong> ({dexCount} DEX{dexCount === 1 ? '' : 's'})
          </span>
        </div>
      </div>

      {/* Stacked DEX bar */}
      {venues.length > 0 && (
        <div className="mb-4">
          <div className="flex h-4 w-full overflow-hidden rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
            {venues.slice(0, 5).map((v, idx) => (
              <div
                key={v.dexId}
                style={{
                  width: `${Math.max(2, v.sharePct)}%`,
                  backgroundColor: VENUE_COLORS[idx % VENUE_COLORS.length],
                }}
                title={`${v.label}: ${fmtUsd(v.reserveUsd)} (${v.sharePct.toFixed(1)}%)`}
              />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {venues.slice(0, 5).map((v, idx) => (
              <span key={v.dexId} className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: VENUE_COLORS[idx % VENUE_COLORS.length] }}
                />
                <span className="font-medium text-[var(--text-primary)]">{v.label}</span>
                <span className="font-mono-tabular">{v.sharePct.toFixed(1)}%</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Exit Stress Simulator */}
      <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-primary)]">
            Simulate Exit Ticket: <span className="font-mono-tabular">{fmtUsd(exitSizeUsd, false)}</span>
          </span>
          <div className="flex gap-1.5 font-mono-tabular text-xs">
            {[10_000, 50_000, 250_000, 1_000_000].map(preset => (
              <button
                key={preset}
                type="button"
                onClick={() => setExitSizeUsd(preset)}
                className={`rounded border px-2 py-0.5 transition ${
                  exitSizeUsd === preset
                    ? 'border-[var(--btn-primary-bg)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--text-primary)]'
                }`}
              >
                {fmtUsd(preset)}
              </button>
            ))}
          </div>
        </div>

        <input
          type="range"
          min={5000}
          max={1_000_000}
          step={5000}
          value={exitSizeUsd}
          onChange={e => setExitSizeUsd(Number(e.target.value))}
          aria-label="Simulated exit size in USD"
          className="mt-2.5 w-full accent-[#101211]"
        />

        <div className="mt-2.5 grid grid-cols-2 gap-3 font-mono-tabular text-xs">
          <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5">
            <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Top Pool Impact</span>
            <strong
              className={`text-base ${
                primaryImpact >= 10
                  ? 'text-[var(--vermilion)]'
                  : primaryImpact >= 3
                    ? 'text-[var(--ochre)]'
                    : 'text-[var(--emerald)]'
              }`}
            >
              {primaryImpact.toFixed(2)}%
            </strong>
          </div>
          <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5">
            <span className="block text-[10px] uppercase text-[var(--text-secondary)]">
              Aggregated ({poolCount} Pools)
            </span>
            <strong
              className={`text-base ${
                aggregatedImpact >= 10
                  ? 'text-[var(--vermilion)]'
                  : aggregatedImpact >= 3
                    ? 'text-[var(--ochre)]'
                    : 'text-[var(--emerald)]'
              }`}
            >
              {aggregatedImpact.toFixed(2)}%
            </strong>
          </div>
        </div>
      </div>

      {topPools.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left font-mono-tabular text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[10px] uppercase text-[var(--text-secondary)]">
                <th className="py-1.5 pr-3">Pool</th>
                <th className="py-1.5 pr-3">DEX</th>
                <th className="py-1.5 pr-3 text-right">Liquidity</th>
                <th className="py-1.5 pr-3 text-right">24h Vol ({fmtUsd(totalVolume24h)} total)</th>
                <th className="py-1.5 text-right">Traders / Churn</th>
              </tr>
            </thead>
            <tbody>
              {topPools.slice(0, 4).map(p => (
                <tr key={p.address} className="border-b border-[var(--border-hairline)] last:border-b-0">
                  <td className="py-1.5 pr-3 font-sans font-medium text-[var(--text-primary)]">{p.name}</td>
                  <td className="py-1.5 pr-3 text-[var(--text-secondary)]">{formatDexLabel(p.dexId)}</td>
                  <td className="py-1.5 pr-3 text-right">{fmtUsd(p.reserveUsd)}</td>
                  <td className="py-1.5 pr-3 text-right">{fmtUsd(p.volume24h)}</td>
                  <td className="py-1.5 text-right">
                    {fmtCompact(p.uniqueTraders24h)} | {fmtRatio(p.txsPerTrader)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
