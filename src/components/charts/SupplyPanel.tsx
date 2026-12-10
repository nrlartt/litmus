import { fmtCompact, fmtUsd, shortAddr } from '@/src/lib/forensics/format'
import type { SolanaMintVerification, TopHolderEntry } from '@/src/lib/forensics/types'

interface SupplyPanelProps {
  holderCount: number | null
  top10Pct: number | null
  pct11to20: number | null
  pct21to40: number | null
  restPct: number | null
  devHoldingPct: number | null
  gtScore: number | null
  onChain: SolanaMintVerification
  topHolders: TopHolderEntry[]
}

export function SupplyPanel({
  holderCount,
  top10Pct,
  pct11to20,
  pct21to40,
  restPct,
  devHoldingPct,
  gtScore,
  onChain,
  topHolders,
}: SupplyPanelProps) {
  const bands = [
    { label: 'Top 10', pct: top10Pct ?? 0, color: '#141412' },
    { label: '11–20', pct: pct11to20 ?? 0, color: '#5C5952' },
    { label: '21–40', pct: pct21to40 ?? 0, color: '#1E4D8C' },
    { label: 'Rest', pct: restPct ?? 0, color: '#0E7650' },
  ]

  return (
    <div className="broadsheet-card rounded-md p-4 sm:p-5">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <span className="font-mono-tabular text-[11px] font-semibold uppercase tracking-widest text-[#5C5952]">
            Supply &amp; On-Chain Authority Audit
          </span>
          <h3 className="font-serif-display text-xl font-semibold text-[#141412]">
            Holder Concentration &amp; SPL Mint Controls
          </h3>
        </div>
        <div className="font-mono-tabular flex flex-wrap gap-2 text-xs">
          {holderCount !== null && (
            <span className="rounded border border-[#DDD7CA] bg-[#F6F3EC] px-2.5 py-1">
              Holders <strong>{fmtCompact(holderCount)}</strong>
            </span>
          )}
          {gtScore !== null && (
            <span className="rounded border border-[#DDD7CA] bg-[#F6F3EC] px-2.5 py-1">
              GT Score <strong>{gtScore.toFixed(1)}</strong>
            </span>
          )}
        </div>
      </div>

      {/* On-chain SPL Authority Pills */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 font-mono-tabular text-xs sm:grid-cols-4">
        <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-2.5">
          <span className="block text-[10px] uppercase text-[#5C5952]">Solana RPC</span>
          <strong className={onChain.verified ? 'text-[#0E7650]' : 'text-[#B5680A]'}>
            {onChain.verified ? `Slot #${onChain.slot?.toLocaleString('en-US')}` : 'Unverified'}
          </strong>
        </div>
        <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-2.5">
          <span className="block text-[10px] uppercase text-[#5C5952]">Mint Authority</span>
          <strong className={onChain.mintAuthority === null ? 'text-[#0E7650]' : 'text-[#C12E26]'}>
            {onChain.verified
              ? onChain.mintAuthority === null
                ? 'Revoked'
                : shortAddr(onChain.mintAuthority)
              : '--'}
          </strong>
        </div>
        <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-2.5">
          <span className="block text-[10px] uppercase text-[#5C5952]">Freeze Authority</span>
          <strong className={onChain.freezeAuthority === null ? 'text-[#0E7650]' : 'text-[#C12E26]'}>
            {onChain.verified
              ? onChain.freezeAuthority === null
                ? 'Revoked'
                : shortAddr(onChain.freezeAuthority)
              : '--'}
          </strong>
        </div>
        <div className="rounded border border-[#DDD7CA] bg-[#F6F3EC] p-2.5">
          <span className="block text-[10px] uppercase text-[#5C5952]">Dev Holding</span>
          <strong className={(devHoldingPct ?? 0) > 10 ? 'text-[#C12E26]' : 'text-[#141412]'}>
            {devHoldingPct !== null ? `${devHoldingPct.toFixed(2)}%` : '0.00%'}
          </strong>
        </div>
      </div>

      {/* Distribution bar */}
      {top10Pct !== null && (
        <div className="mb-4">
          <div className="flex h-4 w-full overflow-hidden rounded border border-[#DDD7CA]">
            {bands.map(b => (
              <div
                key={b.label}
                style={{ width: `${Math.max(1, b.pct)}%`, backgroundColor: b.color }}
                title={`${b.label}: ${b.pct.toFixed(1)}%`}
              />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {bands.map(b => (
              <span key={b.label} className="inline-flex items-center gap-1.5 text-[#5C5952]">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: b.color }} />
                <span className="font-medium text-[#141412]">{b.label}</span>
                <span className="font-mono-tabular">{b.pct.toFixed(1)}%</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Top Holders Ledger */}
      {topHolders.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono-tabular text-xs">
            <thead>
              <tr className="border-b border-[#DDD7CA] text-[10px] uppercase text-[#5C5952]">
                <th className="py-1.5 pr-2">#</th>
                <th className="py-1.5 pr-3">Account</th>
                <th className="py-1.5 pr-3 text-right">Supply %</th>
                <th className="py-1.5 text-right">Est. Value</th>
              </tr>
            </thead>
            <tbody>
              {topHolders.slice(0, 6).map(h => (
                <tr key={`${h.rank}-${h.address}`} className="border-b border-[#DDD7CA]/40 last:border-b-0">
                  <td className="py-1.5 pr-2 text-[#5C5952]">{h.rank}</td>
                  <td className="py-1.5 pr-3">
                    <a
                      href={`https://solscan.io/account/${h.address}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#1E4D8C] underline decoration-[#1E4D8C]/40 hover:text-[#141412]"
                    >
                      {shortAddr(h.address, 5, 5)} ↗
                    </a>
                    {h.label && <span className="ml-1.5 text-[10px] text-[#5C5952]">({h.label})</span>}
                  </td>
                  <td className="py-1.5 pr-3 text-right font-semibold">
                    <div className="inline-flex items-center gap-2">
                      <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-[#E2DDD2] sm:inline-block">
                        <span
                          className="block h-full bg-[#111210]"
                          style={{ width: `${Math.min(100, h.percentage * 2)}%` }}
                        />
                      </span>
                      <span>{h.percentage.toFixed(2)}%</span>
                    </div>
                  </td>
                  <td className="py-1.5 text-right text-[#5C5952]">{fmtUsd(h.valueUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
