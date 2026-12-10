import { CoinGeckoAttribution } from '@/src/components/CoinGeckoAttribution'
import { DivergenceChart } from '@/src/components/charts/DivergenceChart'
import { OrderflowChart } from '@/src/components/charts/OrderflowChart'
import { RegimeBadge } from '@/src/components/RegimeBadge'
import { fmtPct, fmtPrice, fmtRatio, fmtUsd } from '@/src/lib/forensics/format'
import type { TokenDossier } from '@/src/lib/forensics/types'
import { getTokenDossier } from '@/src/server/coingecko/service'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default async function EmbedTokenPage(props: {
  params: Promise<{ mint: string }>
  searchParams: Promise<{ chart?: string; theme?: string }>
}) {
  const { mint } = await props.params
  const { chart = 'verdict', theme = 'paper' } = await props.searchParams

  const dark = theme === 'ink'
  const wrapperCls = dark
    ? 'min-h-screen bg-[#141412] text-[#F6F3EC] p-3 sm:p-4'
    : 'min-h-screen bg-[#F6F3EC] text-[#141412] p-3 sm:p-4'

  let d: TokenDossier | null = null
  try {
    d = await getTokenDossier(mint)
  } catch {
    d = null
  }

  if (!d) {
    return (
      <div data-theme={dark ? 'dark' : 'light'} className={wrapperCls}>
        <div className="rounded border border-current/20 p-4 text-xs">
          Unable to load live widget for {mint}.
        </div>
      </div>
    )
  }

  const impact50k = d.liquidity.slippage.find(s => s.tradeUsd === 50_000)?.aggregatedImpactPct ?? 0

  return (
    <div data-theme={dark ? 'dark' : 'light'} className={wrapperCls}>
      <div className="mx-auto max-w-3xl space-y-2.5">
        {chart === 'divergence' ? (
          <div className={dark ? 'text-[#141412]' : ''}>
            <DivergenceChart
              symbol={d.symbol}
              mode={d.divergence.mode}
              priceChangePct={d.divergence.priceChangePct}
              holderChangePct={d.divergence.holderChangePct}
              divergenceSpreadPct={d.divergence.divergenceSpreadPct}
              label={d.divergence.label}
              points={d.divergence.points}
              compact
            />
          </div>
        ) : chart === 'tape' ? (
          <div className={dark ? 'text-[#141412]' : ''}>
            <OrderflowChart
              sampleSize={d.orderflow.sampleSize}
              uniqueWallets={d.orderflow.uniqueWallets}
              uniqueWalletRatio={d.orderflow.uniqueWalletRatio}
              top5WalletVolumeSharePct={d.orderflow.top5WalletVolumeSharePct}
              anomalousCount={d.orderflow.anomalousCount}
              totalBuyUsd={d.orderflow.totalBuyUsd}
              totalSellUsd={d.orderflow.totalSellUsd}
              netFlowUsd={d.orderflow.netFlowUsd}
              summaryLine={d.orderflow.summaryLine}
              cohorts={d.orderflow.cohorts}
              recentNotable={d.orderflow.recentNotable}
              compact
            />
          </div>
        ) : (
          <div
            className={`rounded-md border p-4 ${
              dark
                ? 'border-[#33322D] bg-[#1D1D1A] text-[#F6F3EC]'
                : 'border-[#DDD7CA] bg-[#FDFBF7] text-[#141412]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <strong className="font-serif-display text-2xl">{d.symbol}</strong>
                  <RegimeBadge regime={d.regime} />
                </div>
                <div className="font-mono-tabular mt-1 flex items-center gap-3 text-sm">
                  <span className="font-bold">{fmtPrice(d.priceUsd)}</span>
                  <span className={d.priceChange24h >= 0 ? 'text-[#0E7650]' : 'text-[#C12E26]'}>
                    {fmtPct(d.priceChange24h)}
                  </span>
                </div>
              </div>
              <div className="text-right font-mono-tabular">
                <div className="text-[10px] uppercase opacity-70">Integrity Score</div>
                <div className="text-3xl font-extrabold">{d.integrityScore}/100</div>
              </div>
            </div>

            <p className="mt-2 text-xs opacity-80">{d.headline}</p>

            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-current/15 pt-2.5 font-mono-tabular text-xs">
              <div>
                <span className="block text-[10px] uppercase opacity-70">Txs/Trader</span>
                <strong>{fmtRatio(d.metrics.weightedTxsPerTrader)}</strong>
              </div>
              <div>
                <span className="block text-[10px] uppercase opacity-70">Recent Net</span>
                <strong>{fmtUsd(d.orderflow.netFlowUsd)}</strong>
              </div>
              <div>
                <span className="block text-[10px] uppercase opacity-70">$50k Exit Slip</span>
                <strong>{impact50k.toFixed(2)}%</strong>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between px-1 font-mono-tabular text-[10px] opacity-85">
          <CoinGeckoAttribution compact />
          <Link href={`/token/${d.mint}`} target="_blank" className="underline">
            Open Full LITMUS Dossier ↗
          </Link>
        </div>
      </div>
    </div>
  )
}
