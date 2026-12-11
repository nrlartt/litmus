'use client'

import { fmtPct, fmtUsd, shortAddr } from '@/src/lib/forensics/format'
import type { NotableTrade, OrderflowCohort } from '@/src/lib/forensics/types'

interface OrderflowChartProps {
  sampleSize: number
  uniqueWallets: number
  uniqueWalletRatio: number
  top5WalletVolumeSharePct: number
  anomalousCount: number
  totalBuyUsd: number
  totalSellUsd: number
  netFlowUsd: number
  summaryLine: string
  cohorts: OrderflowCohort[]
  recentNotable: NotableTrade[]
  compact?: boolean
}

export function OrderflowChart({
  sampleSize,
  uniqueWallets,
  uniqueWalletRatio,
  top5WalletVolumeSharePct,
  anomalousCount,
  totalBuyUsd,
  totalSellUsd,
  netFlowUsd,
  summaryLine,
  cohorts,
  recentNotable,
  compact = false,
}: OrderflowChartProps) {
  const maxAbsNet = Math.max(1, ...cohorts.map(c => Math.abs(c.netUsd)))

  return (
    <div className="editorial-card rounded-lg p-4 sm:p-5">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
            Microstructure Tape | Last {sampleSize} Trades
          </span>
          <h3 className="font-serif-display text-xl font-semibold text-[var(--text-primary)]">
            Whale vs. Retail Net Orderflow
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{summaryLine}</p>
        </div>
        <div className="font-mono-tabular flex flex-wrap gap-2 text-xs">
          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1">
            Buys <strong className="text-[var(--emerald)]">{fmtUsd(totalBuyUsd)}</strong>
          </span>
          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1">
            Sells <strong className="text-[var(--vermilion)]">{fmtUsd(totalSellUsd)}</strong>
          </span>
          <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1">
            Net{' '}
            <strong className={netFlowUsd >= 0 ? 'text-[var(--emerald)]' : 'text-[var(--vermilion)]'}>
              {fmtUsd(netFlowUsd)}
            </strong>
          </span>
        </div>
      </div>

      {/* Diverging Cohort Bars */}
      <div className="space-y-3 py-2">
        {cohorts.map(c => {
          const pctWidth = Math.min(100, (Math.abs(c.netUsd) / maxAbsNet) * 100)
          const isPositive = c.netUsd >= 0
          return (
            <div key={c.id} className="grid grid-cols-12 items-center gap-2 text-xs">
              <div className="col-span-4 sm:col-span-3">
                <div className="font-semibold text-[var(--text-primary)]">{c.label}</div>
                <div className="font-mono-tabular text-[10px] text-[var(--text-secondary)]">
                  {c.rangeLabel} | {c.tradeCount} txs
                </div>
              </div>

              <div className="col-span-5 sm:col-span-6">
                <div className="relative flex h-6 items-center">
                  {/* Center Axis */}
                  <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[var(--border-hairline)]" />
                  {/* Left half (Sells) */}
                  <div className="flex w-1/2 justify-end pr-0.5">
                    {!isPositive && (
                      <div
                        className="h-4 rounded-l bg-[#C12E26]"
                        style={{ width: `${pctWidth}%` }}
                      />
                    )}
                  </div>
                  {/* Right half (Buys) */}
                  <div className="flex w-1/2 justify-start pl-0.5">
                    {isPositive && (
                      <div
                        className="h-4 rounded-r bg-[#0E7650]"
                        style={{ width: `${pctWidth}%` }}
                      />
                    )}
                  </div>
                </div>
              </div>

              <div
                className={`col-span-3 text-right font-mono-tabular font-semibold ${
                  isPositive ? 'text-[var(--emerald)]' : 'text-[var(--vermilion)]'
                }`}
              >
                {c.netUsd >= 0 ? `+${fmtUsd(c.netUsd)}` : fmtUsd(c.netUsd)}
              </div>
            </div>
          )
        })}
      </div>

      {/* Tape Health Strip */}
      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--border-hairline)] pt-3 font-mono-tabular text-xs">
        <div>
          <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Unique Wallets</span>
          <strong className="text-[var(--text-primary)]">
            {uniqueWallets} ({fmtPct(uniqueWalletRatio * 100, false)})
          </strong>
        </div>
        <div>
          <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Top 5 Wallet Share</span>
          <strong className={top5WalletVolumeSharePct > 60 ? 'text-[var(--vermilion)]' : 'text-[var(--text-primary)]'}>
            {top5WalletVolumeSharePct.toFixed(1)}%
          </strong>
        </div>
        <div>
          <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Flagged Anomalies</span>
          <strong className={anomalousCount > 0 ? 'text-[var(--vermilion)]' : 'text-[var(--emerald)]'}>
            {anomalousCount}
          </strong>
        </div>
      </div>

      {!compact && recentNotable.length > 0 && (
        <div className="mt-4 border-t border-[var(--border-hairline)] pt-3">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Largest Prints in Sample
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono-tabular text-xs">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] text-[10px] uppercase text-[var(--text-secondary)]">
                  <th className="py-1.5 pr-3">Side</th>
                  <th className="py-1.5 pr-3">Size (USD)</th>
                  <th className="py-1.5 pr-3">Venue</th>
                  <th className="py-1.5 pr-3">Maker Wallet</th>
                  <th className="py-1.5 text-right">Explorer</th>
                </tr>
              </thead>
              <tbody>
                {recentNotable.slice(0, 5).map(t => (
                  <tr key={t.txHash} className="border-b border-[var(--border-hairline)] last:border-b-0">
                    <td
                      className={`py-1.5 pr-3 font-semibold uppercase ${
                        t.kind === 'buy' ? 'text-[var(--emerald)]' : 'text-[var(--vermilion)]'
                      }`}
                    >
                      {t.kind}
                    </td>
                    <td className="py-1.5 pr-3 font-semibold text-[var(--text-primary)]">{fmtUsd(t.volumeUsd)}</td>
                    <td className="py-1.5 pr-3 text-[var(--text-secondary)]">{t.dex}</td>
                    <td className="py-1.5 pr-3 text-[var(--text-secondary)]">{shortAddr(t.wallet)}</td>
                    <td className="py-1.5 text-right">
                      <a
                        href={`https://solscan.io/tx/${t.txHash}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[var(--cobalt)] underline"
                      >
                        {shortAddr(t.txHash, 4, 4)} ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
