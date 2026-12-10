import { RegimeBadge } from '@/src/components/RegimeBadge'
import { fmtPct, fmtPrice, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import type { PulseEdition } from '@/src/lib/forensics/types'
import { getMarketPulse } from '@/src/server/coingecko/service'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default async function EmbedPulsePage(props: {
  searchParams: Promise<{ theme?: string }>
}) {
  const { theme = 'paper' } = await props.searchParams
  const dark = theme === 'ink'

  let pulse: PulseEdition | null = null
  try {
    pulse = await getMarketPulse()
  } catch {
    pulse = null
  }

  if (!pulse) {
    return <div className="p-4 text-xs">Live pulse unavailable.</div>
  }

  const top5 = pulse.pools.slice(0, 5)

  return (
    <div
      className={`min-h-screen p-3 sm:p-4 ${
        dark ? 'bg-[#141412] text-[#F6F3EC]' : 'bg-[#F6F3EC] text-[#141412]'
      }`}
    >
      <div
        className={`mx-auto max-w-3xl rounded-md border p-4 space-y-3 ${
          dark ? 'border-[#33322D] bg-[#1D1D1A]' : 'border-[#DDD7CA] bg-[#FDFBF7]'
        }`}
      >
        <div className="flex items-center justify-between border-b border-current/15 pb-2">
          <strong className="font-serif-display text-lg">LITMUS · Solana Market Pulse</strong>
          <span className="font-mono-tabular text-xs">
            SOL {fmtPrice(pulse.solSpot.priceUsd)} ({fmtPct(pulse.solSpot.change24h)})
          </span>
        </div>

        <p className="text-sm font-semibold leading-snug">{pulse.summary.headline}</p>

        <div className="grid grid-cols-3 gap-2 font-mono-tabular text-xs">
          <div>
            <span className="block text-[10px] uppercase opacity-70">24h Audited Vol</span>
            <strong>{fmtUsd(pulse.summary.totalAuditedVolume24h)}</strong>
          </div>
          <div>
            <span className="block text-[10px] uppercase opacity-70">Organic Share</span>
            <strong className="text-[#0E7650]">{pulse.summary.organicVolumeSharePct.toFixed(0)}%</strong>
          </div>
          <div>
            <span className="block text-[10px] uppercase opacity-70">Mirage Alerts</span>
            <strong className="text-[#C12E26]">{pulse.summary.mirageAlertCount}</strong>
          </div>
        </div>

        <div className="space-y-1.5 border-t border-current/15 pt-2 font-mono-tabular text-xs">
          {top5.map(p => (
            <div key={p.poolAddress} className="flex items-center justify-between gap-2">
              <Link href={`/token/${p.mint}`} target="_blank" className="font-sans font-semibold hover:underline">
                {p.symbol}
              </Link>
              <div className="flex items-center gap-2">
                <span>{fmtUsd(p.volume24h)}</span>
                <span>{fmtRatio(p.txsPerTrader)}</span>
                <RegimeBadge regime={p.regime} short />
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-current/15 pt-2 font-mono-tabular text-[10px] opacity-75">
          <span>CoinGecko API · Auto-Refreshing</span>
          <Link href="/" target="_blank" className="underline">
            Explore Full Mirage Map ↗
          </Link>
        </div>
      </div>
    </div>
  )
}
