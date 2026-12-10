import { fmtCompact, fmtPct, fmtUsd } from '@/src/lib/forensics/format'
import type { CategoryFlow, TreasurySummary } from '@/src/lib/forensics/types'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'

export function MacroBand({
  treasury,
  categories,
}: {
  treasury: TreasurySummary | null
  categories: CategoryFlow[]
}) {
  const maxAbsCat = Math.max(1, ...categories.map(c => Math.abs(c.change24hPct)))

  return (
    <section className="grid gap-6 lg:grid-cols-2">
      {/* Corporate SOL Treasuries */}
      <div className="editorial-card flex flex-col justify-between rounded-lg p-5">
        <div>
          <div className="mb-3">
            <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
              Public Balance Sheets
            </span>
            <h2 className="font-serif-display text-2xl font-semibold text-[var(--text-primary)]">
              Corporate Solana Treasuries
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Listed equities holding SOL directly on balance sheets.
            </p>
          </div>

          {!treasury ? (
            <div className="py-6 text-xs text-[var(--text-secondary)]">
              Public Solana treasury ledger temporarily unavailable.
            </div>
          ) : (
            <>
              <div className="mb-4 grid grid-cols-3 gap-3 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 font-mono-tabular">
                <div>
                  <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Total SOL Held</span>
                  <strong className="text-base text-[var(--text-primary)]">{fmtCompact(treasury.totalHoldingsSol)} SOL</strong>
                </div>
                <div>
                  <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Mark-to-Market</span>
                  <strong className="text-base text-[var(--text-primary)]">{fmtUsd(treasury.totalValueUsd)}</strong>
                </div>
                <div>
                  <span className="block text-[10px] uppercase text-[var(--text-secondary)]">Supply Share</span>
                  <strong className="text-base text-[#0E7650]">{treasury.supplyDominancePct.toFixed(2)}%</strong>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono-tabular text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[10px] uppercase text-[var(--text-secondary)]">
                      <th className="py-1.5 pr-2">Entity</th>
                      <th className="py-1.5 pr-2">Ticker</th>
                      <th className="py-1.5 pr-2 text-right">SOL Holdings</th>
                      <th className="py-1.5 text-right">USD Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {treasury.companies.map(c => (
                      <tr key={`${c.symbol}-${c.name}`} className="border-b border-[var(--border-hairline)] last:border-b-0">
                        <td className="py-2 pr-2 font-sans font-medium text-[var(--text-primary)]">{c.name}</td>
                        <td className="py-2 pr-2 text-[var(--text-secondary)]">{c.symbol}</td>
                        <td className="py-2 pr-2 text-right font-semibold text-[var(--text-primary)]">{fmtCompact(c.holdings)}</td>
                        <td className="py-2 text-right text-[var(--text-secondary)]">{fmtUsd(c.currentValueUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        <div className="mt-4 flex justify-end border-t border-[var(--border-hairline)] pt-2.5">
          <CoinGeckoAttribution compact />
        </div>
      </div>

      {/* Sector & Narrative Rotation */}
      <div className="editorial-card flex flex-col justify-between rounded-lg p-5">
        <div>
          <div className="mb-3">
            <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[var(--text-secondary)]">
              24h Capital Rotation
            </span>
            <h2 className="font-serif-display text-2xl font-semibold text-[var(--text-primary)]">
              Sector &amp; Narrative Flows
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              24-hour market-cap momentum and spot turnover across Solana and adjacent categories.
            </p>
          </div>

          {categories.length === 0 ? (
            <div className="py-6 text-xs text-[var(--text-secondary)]">Category flow feed unavailable.</div>
          ) : (
            <div className="space-y-3">
              {categories.map(cat => {
                const w = Math.min(100, (Math.abs(cat.change24hPct) / maxAbsCat) * 100)
                const pos = cat.change24hPct >= 0
                return (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">{cat.name}</span>
                      <div className="font-mono-tabular flex items-center gap-3">
                        <span className="text-[var(--text-secondary)]">Vol {fmtUsd(cat.volume24hUsd)}</span>
                        <span className={`font-bold ${pos ? 'text-[#0E7650]' : 'text-[#C12E26]'}`}>
                          {fmtPct(cat.change24hPct)}
                        </span>
                      </div>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-sm border border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
                      <div
                        className={`h-full ${pos ? 'bg-[#0E7650]' : 'bg-[#C12E26]'}`}
                        style={{ width: `${Math.max(3, w)}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="mt-4 flex justify-end border-t border-[var(--border-hairline)] pt-2.5">
          <CoinGeckoAttribution compact />
        </div>
      </div>
    </section>
  )
}
