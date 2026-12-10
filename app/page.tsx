import { BroadsheetFooter } from '@/src/components/BroadsheetFooter'
import { Masthead } from '@/src/components/Masthead'
import { PulseDesk } from '@/src/components/PulseDesk'
import type { PulseEdition } from '@/src/lib/forensics/types'
import { getMarketPulse } from '@/src/server/coingecko/service'
import { hasCoinGeckoKey } from '@/src/server/env'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const keyConfigured = hasCoinGeckoKey()
  let edition: PulseEdition | null = null
  let loadError: string | null = null

  if (keyConfigured) {
    try {
      edition = await getMarketPulse()
    } catch (err) {
      loadError = err instanceof Error ? err.message : 'Unable to reach CoinGecko Onchain API.'
    }
  }

  if (!keyConfigured) {
    return (
      <div className="min-h-screen bg-[#F6F3EC]">
        <Masthead activePath="pulse" />
        <main className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
          <div className="broadsheet-card double-rule-top rounded-md p-6">
            <h1 className="font-serif-display text-3xl font-bold text-[#141412]">
              CoinGecko API Key Required
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#5C5952]">
              LITMUS operates exclusively on live market and on-chain data. Set{' '}
              <code className="font-mono-tabular rounded bg-[#F6F3EC] px-1.5 py-0.5 text-[#141412]">
                COINGECKO_API_KEY
              </code>{' '}
              in your environment to enable the Daily Edition and forensic token audits.
            </p>
            <div className="mt-4">
              <Link
                href="/methodology"
                className="font-mono-tabular text-xs font-semibold text-[#1E4D8C] underline"
              >
                Read Forensic Methodology →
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
      <div className="min-h-screen bg-[#F6F3EC]">
        <Masthead activePath="pulse" />
        <main className="mx-auto max-w-3xl px-4 py-16 sm:px-8">
          <div className="broadsheet-card double-rule-top rounded-md p-6">
            <h1 className="font-serif-display text-3xl font-bold text-[#141412]">
              Live Market Feed Unavailable
            </h1>
            <p className="mt-2 text-sm text-[#5C5952]">{loadError}</p>
            <p className="mt-3 text-xs text-[#5C5952]">
              You can still search any Solana SPL mint directly using the audit bar above.
            </p>
          </div>
        </main>
        <BroadsheetFooter />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#F6F3EC]">
      <Masthead solSpot={edition.solSpot} asOf={edition.asOf} activePath="pulse" />
      <PulseDesk edition={edition} />
      <BroadsheetFooter />
    </div>
  )
}
