import { BroadsheetFooter } from '@/src/components/BroadsheetFooter'
import { Masthead, type TickerItem } from '@/src/components/Masthead'
import { WireDesk } from '@/src/components/WireDesk'
import type { WireEdition } from '@/src/lib/forensics/types'
import { getMarketWire } from '@/src/server/coingecko/service'
import { hasCoinGeckoKey } from '@/src/server/env'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const keyConfigured = hasCoinGeckoKey()
  let edition: WireEdition | null = null
  let loadError: string | null = null

  if (keyConfigured) {
    try {
      edition = await getMarketWire()
    } catch (err) {
      loadError = err instanceof Error ? err.message : 'Unable to reach CoinGecko Onchain API.'
    }
  }

  if (!keyConfigured) {
    return (
      <div className="min-h-screen">
        <Masthead activePath="wire" />
        <main className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
          <div className="editorial-card double-rule-top rounded-md p-6">
            <h1 className="font-serif-display text-3xl font-bold text-[#111210]">
              CoinGecko API Key Required
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#5C5952]">
              LITMUS runs strictly on live market and on-chain data. Set{' '}
              <code className="font-mono-tabular rounded bg-[#F5F3EE] px-1.5 py-0.5 text-[#111210]">
                COINGECKO_API_KEY
              </code>{' '}
              in your environment to enable Today&apos;s Desk and token audits.
            </p>
            <div className="mt-4">
              <Link
                href="/docs"
                className="font-mono-tabular text-xs font-semibold text-[#1E4D8C] underline"
              >
                Read API &amp; Setup Docs -&gt;
              </Link>
            </div>
          </div>
        </main>
        <BroadsheetFooter />
      </div>
    )
  }

  if (!edition) {
    return (
      <div className="min-h-screen">
        <Masthead activePath="wire" />
        <main className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
          <div className="editorial-card double-rule-top rounded-md p-6">
            <h1 className="font-serif-display text-3xl font-bold text-[#111210]">
              Live Market Feed Unavailable
            </h1>
            <p className="mt-2 text-sm text-[#5C5952]">{loadError}</p>
            <p className="mt-3 text-xs text-[#5C5952]">
              You can still audit any Solana SPL mint directly using the search bar above.
            </p>
          </div>
        </main>
        <BroadsheetFooter />
      </div>
    )
  }

  const tickerItems: TickerItem[] = edition.pools
    .filter(p => p.regime === 'ORGANIC_CONVICTION' || p.volume24h > 1_000_000)
    .slice(0, 6)
    .map(p => ({
      mint: p.mint,
      symbol: p.symbol,
      quickScore: p.quickScore,
      priceChange24h: p.priceChange24h,
    }))

  return (
    <div className="min-h-screen">
      <Masthead
        solSpot={edition.solSpot}
        tickerItems={tickerItems}
        asOf={edition.asOf}
        activePath="wire"
      />
      <WireDesk edition={edition} />
      <BroadsheetFooter />
    </div>
  )
}
